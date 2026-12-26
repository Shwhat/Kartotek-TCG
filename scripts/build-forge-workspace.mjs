// Run against a disposable Forge build after build:html and contract compilation.
// No provider downloads, user files or server credentials.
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
const identity = JSON.parse(asset('identity.json'));
const css = asset('tokens.css').toString().replace(/url\("\.\/([a-z0-9-]+\.woff2)"\)/g, (_,file) =>
  'url("data:font/woff2;base64,' + asset(file).toString('base64') + '")');
assert(!css.includes('url("./'));
const controls = readFileSync(resolve(web,'src/kartotek.css'),'utf8');
const editorControls = read('workspace.css');
const favicon = 'data:image/svg+xml;base64,' + asset('favicon.svg').toString('base64');
for (const file of readdirSync(branding).filter(file => file.startsWith('OFL-'))) {
  licenses[file] = asset(file).toString();
}
const assets = `
const workspaceName = ${encode(identity.shortName)} + ' Forge';
document.getElementById('app-brand').replaceChildren(brandImage, workspaceName);
brandImage.src = ${encode(favicon)};
document.querySelector('link[rel="icon"]').href = brandImage.src;
for (const page of ABOUT_PAGES) {
  if (page.slug === 'release-notes') {
    page.body = page.body.replace('# Release notes\\n','# Release notes\\n\\nSince 0.65.0 Forge has the same version as Kartotek, and new changes are in the Kartotek release notes. The versions below are from before that.\\n');
    continue;
  }
  page.body = page.body.replaceAll('ManaWorks Forge',workspaceName);
  if (page.slug === 'overview') page.body = '# Overview\\n\\nForge is the design workspace in Kartotek TCG. Hosted projects use your server account. Standalone projects are local to this browser. Saving or exporting a design never changes stock. Some library features require server data.\\n\\n' + page.body.slice(page.body.indexOf('## In this guide'));
}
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
const html = read('build/toplabel.html').replace(ownVersion,`const APP_VERSION = '${version}'`).replace(/<link rel="manifest"[^>]*>/g,'').replace('href="/logo.svg"','href="data:,"');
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
const editor = html.replace('<title>ManaWorks Forge</title>', '<title>Kartotek Forge</title>')
  .replace('</style>', () => css + controls + editorControls + narrowLayout + '</style>').replace(/\nstart\(\);\s*<\/script>\s*<\/body>/,()=> '\n'+assets+read('bridge.js')+'\n</script></body>');
assert.ok(editor.includes('kartotek-editor'),'Forge start boundary changed');
const options = {entryPoints:[resolve(forge,'workspace.ts')],bundle:true,write:false,target:'es2022'};
const standalone = (await build({...options,globalName:'Forge'})).outputFiles[0].text;
const output = resolve(forge,'build/workspace');
mkdirSync(output,{recursive:true});
writeFileSync(output+'/editor.json',encode(editor));
writeFileSync(output+'/workspace.js',(await build({...options,format:'esm'})).outputFiles[0].text);
const local = readFileSync(new URL('forge-local.html',import.meta.url),'utf8');
writeFileSync(resolve(forge,'build/forge-local.html'),local.replace('/*IDENTITY*/', () => css)
  .replace('<!--FAVICON-->', '<link rel="icon" href="' + favicon + '">')
  .replace('/*WORKSPACE*/',()=>standalone)
  .replace('/*EDITOR*/',()=>encode(editor)));
