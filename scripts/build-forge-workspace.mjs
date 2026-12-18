// Run against a disposable Forge build after build:html and contract compilation.
// No provider downloads, production branding, user files or server credentials.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const forge = resolve('apps/forge');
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
const encode = data => JSON.stringify(data).replaceAll('<','\\u003c');
for (const name of readdirSync('docs/forge-license-review').filter(n=>n.endsWith('.txt'))) {
  licenses[name] = readFileSync('docs/forge-license-review/'+name,'utf8');
}
for (const name of readdirSync(forge+'/ui/vendor').filter(n=>n.includes('LICENSE'))) {
  licenses[name] = read('ui/vendor/'+name);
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
const html = read('build/toplabel.html').replace(/<link rel="manifest"[^>]*>/g,'').replace('href="/logo.svg"','href="data:,"');
assert.ok(html.includes('Synthetic fixture'), 'Only assemble from the neutral verification build');
const narrowLayout = `
  @media (max-width:900px) {
    #main {flex-direction:column; overflow-y:auto; overflow-x:hidden}
    #dockmid {order:-2;flex:none;height:max(470px,75vh)}
    #dock-right {order:-1}
    #dock-left,#dock-right {width:100%!important;height:65vh;flex:none}
    #dock-bottom {height:105px!important}
    .dedge {display:none}
    #workhead {flex-wrap:wrap;gap:4px}
    #workviews {overflow:auto;max-width:100%}
    #app-brand img {display:none}
    #menubar .menu {min-height:32px}
    dialog {max-width:95vw}
    #status {overflow-x:auto}
  }
`;
const editor = html.replace('</style>',narrowLayout+'</style>').replace(/\nstart\(\);\s*<\/script>\s*<\/body>/,()=> '\n'+assets+read('bridge.js')+'\n</script></body>');
assert.ok(editor.includes('kartotek-editor'),'Forge start boundary changed');
const options = {entryPoints:[resolve(forge,'workspace.ts')],bundle:true,write:false,target:'es2022'};
const standalone = (await build({...options,globalName:'Forge'})).outputFiles[0].text;
const output = resolve(forge,'build/workspace');
mkdirSync(output,{recursive:true});
writeFileSync(output+'/editor.json',encode(editor));
writeFileSync(output+'/workspace.js',(await build({...options,format:'esm'})).outputFiles[0].text);
const local = readFileSync(new URL('forge-local.html',import.meta.url),'utf8');
writeFileSync(resolve(forge,'build/forge-local.html'),local.replace('/*WORKSPACE*/',()=>standalone)
  .replace('/*EDITOR*/',()=>encode(editor)));
