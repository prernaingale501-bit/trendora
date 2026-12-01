import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, extname } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const port = Number(process.env.API_PORT || 8787);
const previewMode = process.env.TRENDORA_PREVIEW_MODE === '1';
const adminEmail = process.env.TRENDORA_ADMIN_EMAIL || (previewMode ? '' : 'admin@trendora.demo');
const adminPassword = process.env.TRENDORA_ADMIN_PASSWORD || (previewMode ? '' : 'TrendoraAdmin123!');
const root = resolve(process.cwd());
const dataDir = resolve(process.env.TRENDORA_DATA_DIR || resolve(root, 'server/data'));
const dataFile = resolve(dataDir, 'marketplace.json');
const sessions = new Map();
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp' };
const seed = { vendors:[], products:[], categories:['Women','Men','Kids','Footwear','Accessories','Beauty','Ethnic wear','Western wear','Sportswear','Casual wear','Premium brands','Sale'], coupons:[], banners:[], customers:[], orders:[], payouts:[] };

await mkdir(dataDir, { recursive:true });
try { await readFile(dataFile); } catch { await writeFile(dataFile, JSON.stringify(seed, null, 2)); }
const readDb = async () => JSON.parse(await readFile(dataFile, 'utf8'));
const writeDb = async db => writeFile(dataFile, JSON.stringify(db, null, 2));
const hash = password => scryptSync(password, 'trendora-local-marketplace', 64).toString('hex');
const send = (res, status, body) => { res.writeHead(status, { 'content-type':'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
const bodyOf = req => new Promise((ok, fail) => { let data=''; req.on('data', chunk => data+=chunk); req.on('end', () => { try { ok(data ? JSON.parse(data) : {}); } catch { fail(new Error('Invalid JSON body')); } }); req.on('error', fail); });
const safeVendor = v => { const { passwordHash, ...publicVendor } = v; return publicVendor; };
const currentUser = req => { const token = req.headers.authorization?.replace(/^Bearer\s+/i, ''); return token ? sessions.get(token) : null; };
const requireRole = (req, res, role) => { const user = currentUser(req); if (!user || (role && user.role !== role)) { send(res, 401, { error:'Please sign in with an authorized account.' }); return null; } return user; };

createServer(async (req,res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/api/health') return send(res,200,{ok:true});
    if (url.pathname === '/api/vendor/register' && req.method === 'POST') {
      const form = await bodyOf(req), db = await readDb();
      const { storeName, ownerName, email, password, category } = form;
      if (!storeName || !ownerName || !email || !password || !category) return send(res,400,{error:'Complete every required registration field.'});
      if (String(password).length < 8) return send(res,400,{error:'Use a password with at least 8 characters.'});
      if (db.vendors.some(v => v.email.toLowerCase() === String(email).toLowerCase())) return send(res,409,{error:'An application already exists for this email.'});
      const vendor = { id:randomBytes(8).toString('hex'), storeName:String(storeName).trim(), ownerName:String(ownerName).trim(), email:String(email).trim().toLowerCase(), category:String(category), website:String(form.website || ''), description:String(form.description || ''), status:'pending', submittedAt:new Date().toISOString(), passwordHash:hash(String(password)), products:[], payouts:[] };
      db.vendors.push(vendor); await writeDb(db); return send(res,201,{vendor:safeVendor(vendor),message:'Application submitted. An admin will review your store.'});
    }
    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      const { email='', password='' } = await bodyOf(req); let user;
      if (adminEmail && adminPassword && String(email).toLowerCase() === adminEmail.toLowerCase() && String(password) === adminPassword) user={ id:'admin', name:'TRENDORA Admin', email:String(email).toLowerCase(), role:'admin', status:'approved' };
      else { const db=await readDb(), vendor=db.vendors.find(v=>v.email===String(email).toLowerCase()); if (!vendor || !timingSafeEqual(Buffer.from(vendor.passwordHash),Buffer.from(hash(String(password))))) return send(res,401,{error:'Email or password is incorrect.'}); if (vendor.status !== 'approved') return send(res,403,{error:`Your vendor application is ${vendor.status}. You can sign in once it is approved.`}); user={id:vendor.id,name:vendor.ownerName,email:vendor.email,role:'vendor',status:vendor.status,storeName:vendor.storeName}; }
      const token=randomBytes(32).toString('hex'); sessions.set(token,user); return send(res,200,{token,user});
    }
    if (url.pathname === '/api/auth/logout' && req.method === 'POST') { const token=req.headers.authorization?.replace(/^Bearer\s+/i,''); if(token)sessions.delete(token); return send(res,200,{ok:true}); }
    if (url.pathname === '/api/auth/me' && req.method === 'GET') { const user=currentUser(req); return user?send(res,200,{user}):send(res,401,{error:'Sign in required.'}); }
    if (url.pathname === '/api/admin/vendors' && req.method === 'GET') { if(!requireRole(req,res,'admin'))return; const db=await readDb(); return send(res,200,{vendors:db.vendors.map(safeVendor)}); }
    const decision=url.pathname.match(/^\/api\/admin\/vendors\/([^/]+)$/);
    if(decision && req.method==='PATCH') { if(!requireRole(req,res,'admin'))return; const {status}=await bodyOf(req); if(!['approved','rejected'].includes(status))return send(res,400,{error:'Choose approved or rejected.'}); const db=await readDb(),vendor=db.vendors.find(v=>v.id===decision[1]); if(!vendor)return send(res,404,{error:'Vendor application not found.'}); vendor.status=status; vendor.reviewedAt=new Date().toISOString(); await writeDb(db); return send(res,200,{vendor:safeVendor(vendor)}); }
    if(url.pathname==='/api/vendor/overview' && req.method==='GET') { const user=requireRole(req,res,'vendor');if(!user)return; const db=await readDb(),vendor=db.vendors.find(v=>v.id===user.id);return send(res,200,{vendor:safeVendor(vendor),products:vendor.products,orders:db.orders.filter(o=>o.vendorId===vendor.id),payouts:vendor.payouts}); }
    if(url.pathname==='/api/vendor/products' && req.method==='POST') { const user=requireRole(req,res,'vendor');if(!user)return;const form=await bodyOf(req),db=await readDb(),vendor=db.vendors.find(v=>v.id===user.id);const product={id:randomBytes(8).toString('hex'),name:String(form.name||'').trim(),category:String(form.category||''),price:Number(form.price),inventory:Number(form.inventory),size:String(form.size||''),color:String(form.color||''),status:'active',createdAt:new Date().toISOString()};if(!product.name||!product.category||product.price<=0||product.inventory<0)return send(res,400,{error:'Enter a name, category, valid price and inventory.'});vendor.products.unshift(product);await writeDb(db);return send(res,201,{product}); }
    const inv=url.pathname.match(/^\/api\/vendor\/products\/([^/]+)$/);
    if(inv && req.method==='PATCH') { const user=requireRole(req,res,'vendor');if(!user)return;const body=await bodyOf(req),db=await readDb(),vendor=db.vendors.find(v=>v.id===user.id),product=vendor.products.find(p=>p.id===inv[1]);if(!product)return send(res,404,{error:'Product not found.'});Object.assign(product,body);await writeDb(db);return send(res,200,{product}); }
    if(url.pathname.startsWith('/api/admin/')) { if(!requireRole(req,res,'admin'))return;const db=await readDb();const resource=url.pathname.replace('/api/admin/','').split('/')[0];if(!['products','categories','customers','orders','coupons','banners'].includes(resource))return send(res,404,{error:'Unknown admin resource.'});if(req.method==='GET'){const items=resource==='products'?[...db.products,...db.vendors.flatMap(v=>v.products.map(p=>({...p,vendorId:v.id,vendorName:v.storeName})))]:db[resource];return send(res,200,{items});}if(req.method==='POST'){const item={id:randomBytes(8).toString('hex'),...await bodyOf(req),createdAt:new Date().toISOString()};db[resource].unshift(item);await writeDb(db);return send(res,201,{item});} }
    if(url.pathname.startsWith('/api/')) return send(res,404,{error:'API route not found.'});
    const target=url.pathname==='/'?resolve(root,'dist/index.html'):resolve(root,'dist',`.${decodeURIComponent(url.pathname)}`);
    if(!target.startsWith(resolve(root,'dist')))return send(res,403,{error:'Forbidden'});
    try { const stat=await import('node:fs/promises').then(fs=>fs.stat(target)); if(stat.isFile()){res.writeHead(200,{'content-type':mime[extname(target)]||'application/octet-stream'});createReadStream(target).pipe(res);return;} } catch {}
    if(extname(url.pathname))return send(res,404,{error:'Not found.'});
    createReadStream(resolve(root,'dist/index.html')).on('error',()=>send(res,404,{error:'Build the frontend first.'})).pipe(res);
  } catch(error) { console.error(error); if(!res.headersSent)send(res,500,{error:'The marketplace API could not complete that request.'}); }
}).listen(port,()=>console.log(`TRENDORA API running on http://localhost:${port}`));
