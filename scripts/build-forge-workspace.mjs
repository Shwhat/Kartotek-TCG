// Run against a disposable Forge build after build:html and contract compilation.
// No provider downloads, user files or server credentials.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const forge = resolve('apps/vault/forge');
const read = name => readFileSync(resolve(forge,name),'utf8');
const {build} = createRequire(resolve(forge,'package.json'))('esbuild');
const fonts = JSON.parse(read('assets/fonts/fonts.json'));
const files = {}, licenses = {};
for (const font of fonts) {
  assert.match(font.id,/^[a-z0-9-]+$/);
  assert.equal(font.license,'OFL-1.1');
  licenses[font.name] = read('assets/fonts/'+font.id+'/LICENSE');
  for (const file of Object.values(font.files)) {
    assert.match(file,/^[0-9]+i?\.woff$/);
    const path = '/fonts/'+font.id+'/'+file;
    files[path] = 'data:font/woff;base64,'+readFileSync(resolve(forge,'assets'+path)).toString('base64');
  }
}
assert.equal(Object.keys(files).length,89);
// Forge shows and writes the one Kartotek version instead of its own older number.
const version = process.env.KARTOTEK_VERSION || JSON.parse(readFileSync('apps/vault/package.json','utf8')).version;
assert.match(version,/^\d+\.\d+\.\d+$/);
const encode = data => JSON.stringify(data).replaceAll('<','\\u003c');
for (const name of readdirSync('docs/forge-license-review').filter(n=>n.endsWith('.txt'))) {
  licenses[name] = readFileSync('docs/forge-license-review/'+name,'utf8');
}
for (const name of readdirSync(forge+'/ui/vendor').filter(n=>n.includes('LICENSE'))) {
  licenses[name] = read('ui/vendor/'+name);
}
// Keep the neutral drawing metadata and the manufacturing font library intact.
const web = resolve('apps/vault/apps/web');
const branding = resolve(web, 'public/kartotek');
const asset = file => readFileSync(resolve(branding,file));
const css = asset('tokens.css').toString().replace(/url\("\.\/([a-z0-9-]+\.woff2)"\)/g, (_,file) =>
  'url("data:font/woff2;base64,' + asset(file).toString('base64') + '")');
assert(!css.includes('url("./'));
const controls = readFileSync(resolve(web,'src/kartotek.css'),'utf8');
const editorControls = read('workspace.css');
for (const file of readdirSync(branding).filter(file => file.startsWith('OFL-'))) {
  licenses[file] = asset(file).toString();
}
const assets = `
const embeddedFonts = ${encode(files)};
const thirdPartyNotices = ${encode(licenses)};
const originalFetch = window.fetch.bind(window);
window.fetch = (url, options) => originalFetch(Object.hasOwn(embeddedFonts,url) ? embeddedFonts[url] : url,options);
LIB.fonts = ${encode(fonts)};
const showFonts = fontsDlg;
fontsDlg = function() {
  showFonts();
  const details = document.createElement('details'), summary = document.createElement('summary');
  summary.textContent = 'Font and software notices';
  const notices = document.createElement('pre');
  notices.style.whiteSpace = 'pre-wrap';
  notices.textContent = Object.entries(thirdPartyNotices).map(([name,text])=>name+'\\n'+text).join('\\n\\n');
  details.append(summary,notices);
  document.getElementById('dlgbody').append(details);
};
`;
const ownVersion = /const APP_VERSION = '[^']+'/;
assert.match(read('build/toplabel.html'),ownVersion);
const html = read('build/toplabel.html').replace(ownVersion,`const APP_VERSION = '${version}'`);
assert.ok(html.includes('Synthetic fixture'), 'Only assemble from the neutral verification build');
const narrowLayout = `
  @media (max-width:900px) {
    :root:not(.placed) #main {flex-direction:column; overflow-y:auto; overflow-x:hidden}
    :root:not(.placed) #dockmid {order:-2;flex:none;height:max(470px,75vh)}
    :root:not(.placed) :is(#preview-options,#props) {order:-1}
    :root:not(.placed) :is(#setspanel,#props,#preview-options) {width:100%;height:65vh;border:0}
    :root:not(.placed) #labelspanel {height:130px}
    :root:not(.placed) .panel::before {content:attr(data-title);display:block;padding:6px 10px;font-weight:600;border-bottom:1px solid var(--line)}
    :root:not(.placed) #preview-options::before {content:none}
    #workhead {flex-wrap:wrap;gap:4px}
    dialog {max-width:95vw}
    #status {overflow-x:auto}
  }
`;
const editor = html.replace('<title>Forge</title>', '<title>Kartotek Forge</title>')
  .replace('</style>', () => css + controls + editorControls + narrowLayout + '</style>').replace(/\nstart\(\);\s*<\/script>\s*<\/body>/,()=> '\n'+assets+read('bridge.js')+'\n</script></body>');
assert.ok(editor.includes('kartotek-editor'),'Forge start boundary changed');
const options = {entryPoints:[resolve(forge,'workspace.ts')],bundle:true,write:false,target:'es2022'};
const output = resolve(forge,'build/workspace');
mkdirSync(output,{recursive:true});
writeFileSync(output+'/editor.json',encode(editor));
writeFileSync(output+'/workspace.js',(await build({...options,format:'esm'})).outputFiles[0].text);
