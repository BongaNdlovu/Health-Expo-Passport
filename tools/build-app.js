/* Builds the files the Android app carries inside it:   node tools/build-app.js   →   capacitor/www/
   The app is the same built page as the web site (dist/index.html — run tools/build.js first), plus the copies
   it needs to work with no internet: the sign-in library and the fonts from vendor/. A library is copied only
   when its bytes match the integrity hash (SRI) pinned in the page, so the app can never carry a different
   version from the audited one.
   Then run  npx cap sync android  in capacitor/  (tools/sign-app.ps1 does both and signs the result). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const www = path.join(root, 'capacitor', 'www');
const vendor = path.join(root, 'vendor');
const html = fs.readFileSync(path.join(root, 'dist', 'index.html'), 'utf8');

/* the library addresses and their pinned hashes, read from the built page itself (esbuild's formatting:
   var name = "value", object keys as [NAME]: "value" — accept either quote style) */
const constOf = n => (html.match(new RegExp("(?:var |const |,)" + n + " ?= ?['\"]([^'\"]+)['\"]")) || [])[1];
const sriOf = n => (html.match(new RegExp('\\[' + n + "\\] ?:\\s*['\"](sha384-[^'\"]+)['\"]")) || [])[1];
const appOf = n => (html.match(new RegExp('\\[' + n + "\\] ?:\\s*['\"](vendor/[^'\"]+)['\"]")) || [])[1];
const LIBS = ['SB_LIB'];

const problems = [];
for (const n of LIBS) {
  const url = constOf(n), sri = sriOf(n), copy = appOf(n);
  if (!url || !sri || !copy) { problems.push(`${n}: address, hash or app copy not found in index.html`); continue; }
  const file = path.join(root, copy);
  if (!fs.existsSync(file)) { problems.push(`${copy} is missing (download ${url})`); continue; }
  const got = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(file)).digest('base64');
  if (got !== sri) problems.push(`${copy} does not match the pinned hash for ${url}`);
}
for (const f of ['fonts.css']) if (!fs.existsSync(path.join(vendor, f))) problems.push(`vendor/${f} is missing`);
const nsmemDist = path.join(root, 'dist', 'nsmem.js');
if (!fs.existsSync(nsmemDist)) problems.push('dist/nsmem.js is missing — run tools/build.js first');
else if (/NS_DEV_BUILD\s*=\s*true/.test(fs.readFileSync(nsmemDist, 'utf8'))) problems.push('dist/nsmem.js has NS_DEV_BUILD = true — rebuild without NS_DEV_BUILD=1 before packaging the app (H-3)');
if (problems.length) { console.error('NOT built:\n - ' + problems.join('\n - ')); process.exit(1); }

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, 'icons'), { recursive: true });
fs.writeFileSync(path.join(www, 'index.html'), html);
fs.copyFileSync(path.join(root, 'manifest.webmanifest'), path.join(www, 'manifest.webmanifest'));
for (const f of fs.readdirSync(path.join(root, 'icons'))) fs.copyFileSync(path.join(root, 'icons', f), path.join(www, 'icons', f));
fs.cpSync(vendor, path.join(www, 'vendor'), { recursive: true, filter: s => !s.endsWith('README.md') });
/* v1.6.2: the memory helper and the guided tour, exactly as tools/build.js wrote them into dist/ (nsmem.js carries
   the build flag build.js chose: off unless NS_DEV_BUILD=1) */
for (const f of ['nsmem.js']) {
  if (!fs.existsSync(path.join(root, 'dist', f))) { console.error('NOT built: dist/' + f + ' is missing — run tools/build.js first'); process.exit(1); }
  fs.copyFileSync(path.join(root, 'dist', f), path.join(www, f));
}
fs.cpSync(path.join(root, 'dist', 'tutorial'), path.join(www, 'tutorial'), { recursive: true });

const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.relative(www, path.join(d, e.name))); })(www);
console.log(`built capacitor/www/ (${files.length} files; libraries checked against index.html's integrity hashes)`);
files.sort().forEach(f => console.log('  ' + f.replace(/\\/g, '/')));
