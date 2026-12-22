/* Bundles the figure, the movements and three.js into one offline page: assets/trainer/trainer.html */
import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';import {FILES} from './run.mjs';
const D=path.dirname(fileURLToPath(import.meta.url)),R=(f,e='utf8')=>fs.readFileSync(path.join(D,f),e),b64=f=>R(f,null).toString('base64'),out=path.join(D,'../assets/trainer');
let js='(()=>{'+[...FILES,'page'].map(f=>R('src/'+f+'.js')).join('\n')+'})();';
try{const es=await import('esbuild');js=(await es.transform(js,{minify:true,target:'es2020'})).code}catch{}
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><title>Hale trainer</title><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}#stage{position:fixed;inset:0;transition:opacity .18s}</style></head><body><div id="stage" role="img" aria-label="3D exercise demonstration"></div>
<script type="application/json" id="human-meta">${R('data/human.json')}</script><script type="text/plain" id="human-data">${R('data/human.b64').trim()}</script><img id="face-img" alt="" hidden src="data:image/jpeg;base64,${b64('data/face.jpg')}"><img id="eye-img" alt="" hidden src="data:image/jpeg;base64,${b64('data/eye.jpg')}"><img id="hair-img" alt="" hidden src="data:image/jpeg;base64,${b64('data/hair.jpg')}">
<script>${R('data/three.min.js').replace(/<\/script/g,'<\\/script')}</script><script>${js.replace(/<\/script/g,'<\\/script')}</script></body></html>`;
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'trainer.html'),html);console.log((html.length/1e6).toFixed(2)+' MB');
