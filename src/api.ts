export type VendorApplication = { id:string; storeName:string; ownerName:string; email:string; category:string; website?:string; description?:string; status:'pending'|'approved'|'rejected'; submittedAt:string };
export type MarketplaceUser = { id:string; name:string; email:string; role:'admin'|'vendor'|'customer'; status?:string; storeName?:string };
export async function api<T>(path:string, options:RequestInit = {}):Promise<T>{
  const token=localStorage.getItem('trendora-token');
  const response=await fetch(`/api${path}`,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{ } ),...options.headers}});
  const result=await response.json();
  if(!response.ok)throw new Error(result.error||'The request could not be completed.');
  return result as T;
}
