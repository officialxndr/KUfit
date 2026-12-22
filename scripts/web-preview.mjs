// Runs Hale in a desktop browser, for looking at screens without a phone.
//
//   npm run web:preview            build, then serve on http://localhost:8090
//   npm run web:preview -- --serve serve the last build again
//   http://localhost:8090/?demo    skip setup and fill in four months of sample data
//
// The data is in memory only: a reload starts fresh. Camera, Bluetooth, health, widgets, the watch
// and on-device AI don't exist here. The rewrites below only work around expo-sqlite and
// expo-file-system's web builds; none of this ships in the phone app.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(project, 'dist', 'web-preview');
const port = Number(process.env.PORT) || 8090;

if (!process.argv.includes('--serve')) {
  const r = spawnSync('npx expo export --platform web --output-dir dist/web-preview', {
    cwd: project, stdio: 'inherit', shell: true, env: { ...process.env, WEB_PREVIEW: '1' },
  });
  if (r.status) process.exit(r.status);
}

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json',
  '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.gif': 'image/gif',
};

/** Open the in-memory database in its worker before the app's own script runs. */
function boot(html) {
  const entry = html.match(/<script src="([^"]*entry[^"]*)"[^>]*><\/script>/);
  const dir = path.join(root, '_expo/static/js/web');
  const worker = `/_expo/static/js/web/${fs.readdirSync(dir).find((f) => /^worker/.test(f))}`;
  return html.replace(entry[0], `<script>(() => {
    delete Atomics.pause; // expo-sqlite's wait loop times out in browsers that have it
    const W = window.Worker, w = new W('${worker}');
    window.Worker = function () { return w; };
    const go = () => { const s = document.createElement('script'); s.src = '${entry[1]}'; document.body.append(s); if (location.search === '?demo') demo(); };
    const demo = () => {
      const h = window.hale;
      if (!h || !document.getElementById('root').innerText.trim()) return setTimeout(demo, 200);
      const s = h.settings().getState();
      s.completeOnboarding();
      s.setProfile({ name: 'Sam' });
      h.demo();
      h.router.replace('/');
      h.refresh();
    };
    const first = (ev) => { if (ev.data.id === -1) { w.removeEventListener('message', first); go(); } };
    w.addEventListener('message', first);
    w.postMessage({ type: 'open', id: -1, isSync: false, data: { nativeDatabaseId: -1, databasePath: ':memory:', options: {} } });
  })()</script>`);
}

const patch = (js) => js
  .replace(/\.set\(new Uint32Array\(\[(\w)\]\),0\)/g, '.set(new Uint8Array(new Uint32Array([$1]).buffer),0)')
  .replace(/,this\.validatePath\(\)\}/g, ',Object.defineProperties(this,{uri:{value:"file:///x"},exists:{value:false},size:{value:0}})}')
  .replace(/>1e9\)throw/g, '>6e10)throw')
  .replace(/new SharedArrayBuffer\(1048576\)/g, '(window.__sab||(window.__sab=new SharedArrayBuffer(67108864)))');

http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
    'Cross-Origin-Embedder-Policy': 'credentialless',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'no-store',
  });
  if (path.basename(file) === 'index.html') return res.end(boot(fs.readFileSync(file, 'utf8')));
  if (path.extname(file) === '.js') return res.end(patch(fs.readFileSync(file, 'utf8')));
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Hale preview: http://localhost:${port}`));
