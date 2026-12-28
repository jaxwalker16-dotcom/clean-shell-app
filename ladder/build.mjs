// Builds the two Ladder apps from ladder/src/ladder.html. Run: node ladder/build.mjs, then commit what changed.
// Output: ladder/index.html (Jax), ladder/amory/index.html (Amory), their manifests, sw.js and version.json.
import crypto from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const at = p => new URL(p, import.meta.url);
const src = readFileSync(at('src/ladder.html'), 'utf8'), engine = readFileSync(at('engine.js'), 'utf8'), me = readFileSync(at('build.mjs'), 'utf8');
if (src.split('/*ENGINE*/').length !== 2 || src.split('<title>Ladder</title>').length !== 2) throw new Error('src/ladder.html is missing its markers');
const VER = crypto.createHash('sha256').update(src + engine + me).digest('hex').slice(0, 12);

const APPS = {
  '': { who: 'jax', icon: 'icon-jax.png', light: '#ECF1EF', dark: '#0F1B1D' },
  'amory/': { who: 'partner', icon: 'icon-amory.png', light: '#FAFCFF', dark: '#FAFCFF' },
};

const head = (dir, a) => `<title>Ladder</title>
<link rel="manifest" href="/ladder/${dir}manifest.webmanifest">
<link rel="apple-touch-icon" href="/ladder/${a.icon}">
<link rel="icon" href="/ladder/${a.icon}">
<meta name="robots" content="noindex">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Ladder">
<meta name="theme-color" content="${a.light}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="${a.dark}" media="(prefers-color-scheme: dark)">
<script>
window.LADDER_WEB=true;window.LADDER_VER="${VER}";
try{localStorage.setItem("ladderwho","${a.who}")}catch(e){}
if("serviceWorker" in navigator)addEventListener("load",function(){navigator.serviceWorker.register("/ladder/sw.js",{scope:"/ladder/"}).catch(function(){})});
/* A new version is out? Reload when the app comes back to the screen, and every 5 minutes while open. */
(function(){var busy=false;function chk(){if(busy||document.visibilityState=="hidden")return;busy=true;
  fetch("/ladder/version.json",{cache:"no-store"}).then(function(r){return r.json()}).then(function(v){busy=false;
    if(v.v&&v.v!=window.LADDER_VER&&sessionStorage.getItem("ver")!=v.v){var a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;sessionStorage.setItem("ver",v.v);location.reload()}}).catch(function(){busy=false})}
  document.addEventListener("visibilitychange",chk);setInterval(chk,300000)})();
</script>`;

mkdirSync(at('amory/'), { recursive: true });
for (const [dir, a] of Object.entries(APPS)) {
  writeFileSync(at(dir + 'index.html'), src.replace('/*ENGINE*/', () => engine).replace('<title>Ladder</title>', () => head(dir, a)));
  writeFileSync(at(dir + 'manifest.webmanifest'), JSON.stringify({
    id: '/ladder/' + dir, name: 'Ladder', short_name: 'Ladder', start_url: '/ladder/' + dir, scope: '/ladder/', display: 'standalone',
    background_color: a.light, theme_color: a.light, icons: [{ src: '/ladder/' + a.icon, sizes: '512x512', type: 'image/png', purpose: 'any' }],
  }, null, 1) + '\n');
}
writeFileSync(at('version.json'), JSON.stringify({ v: VER }) + '\n');
console.log('built', VER);
