import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const children=[
  spawn(process.execPath,[resolve(root,'server/index.js')],{cwd:root,stdio:'inherit'}),
  spawn(process.execPath,[resolve(root,'node_modules/vite/bin/vite.js')],{cwd:root,stdio:'inherit'}),
];
const stop=()=>children.forEach(child=>child.kill('SIGTERM'));
process.on('SIGINT',stop);
process.on('SIGTERM',stop);
children.forEach(child=>child.on('exit',code=>{if(code&&code!==0){stop();process.exitCode=code;}}));
