import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

assert.equal(process.env.NODE_ENV, 'test');
const dir = mkdtempSync(resolve(tmpdir(), 'kartotek-hosted-'));
const databasePath = resolve(dir, 'test.sqlite');
const db = new DatabaseSync(databasePath);
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  databasePath, passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true,
  pictureDownloads: false, mtgjsonSchedule: false
});
const browser = await chromium.launch();
try {
  db.prepare("INSERT INTO sets(code,name,set_type,released_at,icon_svg_uri) VALUES(?,?,?,?,?)").run('demo','Demo Set','expansion','2026-01-01','https://example.invalid/demo.svg');
  db.prepare("INSERT INTO set_symbols(code,uri,svg) VALUES(?,?,?)").run('demo','https://example.invalid/demo.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M5 0L10 5L5 10L0 5Z"/></svg>');
  const baseURL = await app.listen({host:process.env.KARTOTEK_TEST_HOST ?? '127.0.0.1', port:0});
  const admin = await browser.newPage({baseURL});
  const owner = await browser.newContext({baseURL, viewport:{width:1440,height:960}});
  const page = await owner.newPage();
  const errors = [];
  const headers = {'x-mana-vault':'1'};
  for (const [tab,name] of [[admin,'sample_admin'],[page,'sample_owner']]) {
    tab.setDefaultTimeout(12000);
    tab.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    tab.on('response', r => {
      if (new URL(r.url()).pathname === '/login') errors.push('Unexpected login');
    });
    assert.equal((await tab.request.post('/api/signup',{headers,data:{name,password:'synthetic test'}})).status(),200);
  }
  const link = name => page.getByRole('link',{name,exact:true});
  const button = name => page.getByRole('button',{name,exact:true});
  const name = page.locator('#view-forge .switcher');
  const named = (text,host=page) => host.locator('#view-forge .switcher:enabled').getByText(text,{exact:true}).waitFor();
  // The project's own commands are under its name.
  const project = async (label,host=page) => {
    await host.locator('#view-forge .switcher:enabled').click();
    await host.locator('#dropdown .dd').filter({has:host.getByText(label,{exact:true})}).click();
  };
  const rename = async (text,host=page) => {
    await project('Rename project...',host);
    await host.locator('dialog#dlg[open]').getByLabel('Project name').fill(text);
    await answer(host,'Rename');
    await named(text,host);
  };
  const editor = page.locator('iframe[title="Forge project editor"]');
  const empty = page.getByText('No projects here.',{exact:false});
  const capture = async file => {
    if (process.env.KARTOTEK_SCREENSHOTS) await page.screenshot({path:resolve(process.env.KARTOTEK_SCREENSHOTS,file+'.png')});
  };
  // The Vault menu bar, drawn by the host page, carries the editor's commands.
  const open = async menu => {
    await page.locator('#titlebar').getByText(menu,{exact:true}).click();
    await page.locator('#dropdown').waitFor();
  };
  const row = label => page.locator('#dropdown .dd').filter({has:page.getByText(label,{exact:true})});
  const pick = async (menu,label) => { await open(menu); await row(label).click(); await page.locator('#dropdown').waitFor({state:'detached'}); };
  const checked = async (menu,label) => {
    await open(menu);
    const mark = (await row(label).locator('.ck').innerText()).trim();
    await page.keyboard.press('Escape');
    return mark !== '';
  };
  // The project's own commands are lists on the Forge row.
  const list = async name => {
    await page.locator('.forgemenus').getByRole('button',{name,exact:true}).click();
    await page.locator('#dropdown').waitFor();
  };
  const choose = async (name,label) => { await list(name); await row(label).click(); await page.locator('#dropdown').waitFor({state:'detached'}); };
  // Every title bar menu with the state of each command.
  const menus = async () => {
    const found = {};
    for (const menu of ['File','View','Help']) {
      await open(menu);
      found[menu] = await page.locator('#dropdown .dd').evaluateAll(rows=>rows.map(el=>el.dataset.action));
      await page.keyboard.press('Escape');
      await page.locator('#dropdown').waitFor({state:'detached'});
    }
    return found;
  };
  // Projects kept as files on the computer. Browsers can write to a chosen file only in a secure context, so over
  // plain HTTP every save is a download.
  async function computerFiles() {
    const status = text => page.locator('#pagetabs .phpos').getByText(text,{exact:false}).waitFor();
    const count = () => db.prepare('SELECT count(*) n FROM forge_designs').get().n;
    const stored = count();
    const downloaded = async act => {
      const downloading = page.waitForEvent('download');
      await act();
      const download = await downloading;
      return {name:download.suggestedFilename(),text:readFileSync(await download.path(),'utf8')};
    };
    const where = async label => {
      await page.getByRole('button',{name:'Where to save',exact:true}).click();
      await row(label).click();
    };
    const pickFile = async (act,name,text) => {
      const choosing = page.waitForEvent('filechooser');
      await act();
      await (await choosing).setFiles({name,mimeType:'application/json',buffer:Buffer.from(text)});
    };
    // the file windows of the system cannot be used here, so private files of the browser stand in for them
    const secure = await page.evaluate(()=>isSecureContext);
    const native = await page.evaluate(()=>{
      const kept = [window.showSaveFilePicker,window.showOpenFilePicker];
      window.showSaveFilePicker = window.showOpenFilePicker = undefined;
      window.restorePickers = () => { [window.showSaveFilePicker,window.showOpenFilePicker] = kept; };
      return !!kept[0];
    });
    assert.equal(native,secure);
    // a server project is copied to a file, and stays on the server
    const copy = await downloaded(()=>where('Save a copy to this computer...'));
    assert.equal(copy.name,'Divider revision.forge.json');
    await status('Downloaded Divider revision.forge.json');
    const data = JSON.parse(copy.text);
    assert.equal(data.project.tabs.label.doc.name,'Demo label');
    assert.ok(data.project.library.settings);
    assert.equal(new URL(page.url()).pathname,route);
    // opening the file gives a project of its own
    await project('All projects...');
    const fromList = () => button('Open from this computer...').click();
    await pickFile(fromList,'broken.json','{"format":"something else"}');
    await page.getByText('Could not open that file.',{exact:false}).waitFor();
    await pickFile(fromList,'copy.forge.json',copy.text);
    await page.waitForURL('**/app/forge/new');
    await named('Divider revision');
    await status('Opened copy.forge.json');
    await editor.waitFor();
    assert.equal(await label.inputValue(),'Demo label');
    // Save saves the file again, with the changes, and nothing goes to the server
    await section('Name and size');
    await label.fill('From a file');
    await label.press('Tab');
    const again = await downloaded(()=>button('Save').click());
    assert.equal(JSON.parse(again.text).project.tabs.label.doc.name,'From a file');
    assert.equal(count(),stored);
    // saved, so nothing is asked when it closes; files without a name of their own go by the file name
    await project('All projects...');
    await button('Open from this computer...').waitFor();
    const {library,...old} = JSON.parse(again.text).project;
    await pickFile(fromList,'Older.toplabel (2).json',JSON.stringify({format:'TopLabel project',version:'0.1',project:old}));
    await named('Older');
    await editor.waitFor();
    assert.equal(await label.inputValue(),'From a file');
    // a settings file changes the open project
    page.once('dialog',question=>void question.accept());
    await pickFile(()=>choose('Open','File on this computer...'),'settings.json',
      JSON.stringify({format:'TopLabel settings',kind:'label',document:{...old.tabs.label.doc,name:'From settings'}}));
    await page.locator('#status').getByText('Imported label settings.').waitFor();
    await named('Older');
    await project('All projects...');
    await answer(page,'Discard changes');
    await page.evaluate(()=>window.restorePickers());
    if (secure) {
      await page.evaluate(async ()=>{
        const folder = await navigator.storage.getDirectory();
        window.asked = [];
        window.showSaveFilePicker = async options => {
          window.asked.push(options.suggestedName);
          if (window.cancelPicker) throw new DOMException('','AbortError');
          return folder.getFileHandle('Chosen.forge.json',{create:true});
        };
        window.showOpenFilePicker = async () => [await folder.getFileHandle('Chosen.forge.json')];
        window.chosen = async () => JSON.parse(await (await (await folder.getFileHandle('Chosen.forge.json')).getFile()).text());
      });
      const chosen = () => page.evaluate(()=>window.chosen());
      await link('New project').click();
      await named('New project');
      await editor.waitFor();
      // leaving a project that was never saved offers both places, and cancelling the file window keeps it open
      await set.click();
      await section('Name and size');
      await label.fill('First');
      await label.press('Tab');
      await page.evaluate(()=>{ window.cancelPicker = true; });
      await project('All projects...');
      await answer(page,'Save to this computer');
      await named('New project');
      assert.equal(await label.inputValue(),'First');
      await page.evaluate(()=>{ window.cancelPicker = false; });
      await button('Save').click();
      const form = page.locator('dialog#dlg[open]');
      await form.getByLabel('Project name').fill('On my PC');
      await form.getByLabel('Save to').click();
      await page.getByRole('option',{name:'This computer',exact:true}).click();
      await capture('forge-save-dialog');
      await answer(page,'Save');
      await status('Saved to Chosen.forge.json');
      assert.equal((await chosen()).name,'On my PC');
      // the next save writes to the same file without asking
      await label.fill('Second');
      await label.press('Tab');
      await button('Save').click();
      await page.waitForFunction(async ()=>(await window.chosen()).project.tabs.label.doc.name === 'Second');
      assert.deepEqual(await page.evaluate(()=>window.asked),['New project.forge.json','On my PC.forge.json']);
      await where('Save as another file...');
      await page.waitForFunction(()=>window.asked.length === 3);
      await page.locator('#view-forge .switcher:enabled').waitFor();
      await project('All projects...');
      await capture('forge-projects');
      await button('Open from this computer...').click();
      await named('On my PC');
      await editor.waitFor();
      assert.equal(await label.inputValue(),'Second');
      await section('Name and size');
      await label.fill('Third');
      await label.press('Tab');
      await project('All projects...');
      await answer(page,'Save');
      await button('Open from this computer...').waitFor();
      assert.equal((await chosen()).project.tabs.label.doc.name,'Third');
      assert.equal(count(),stored);
      // moving it to the server makes it a server project
      await button('Open from this computer...').click();
      await named('On my PC');
      await page.getByRole('button',{name:'Where to save',exact:true}).click();
      await page.locator('#dropdown').waitFor();
      await capture('forge-save-menu');
      const moving = requests('POST');
      await row('Save to the server').click();
      const moved = await (await moving).json();
      assert.equal(moved.name,'On my PC');
      await page.waitForURL('**/app/forge/design/'+moved.id);
      assert.equal(count(),stored+1);
      await project('All projects...');
      await page.locator('.wsrow').filter({hasText:'On my PC'}).getByRole('button',{name:'Delete',exact:true}).click();
      await answer(page,'Delete');
      await link('On my PC').waitFor({state:'detached'});
    }
    await link('Divider revision').click();
    await page.waitForURL('**'+route);
    await named('Divider revision');
    await editor.waitFor();
  }
  const requests = method => page.waitForResponse(r => r.request().method() === method && new URL(r.url()).pathname.startsWith('/api/v1/designs'));
  await page.goto('/app/home');
  // A network address over plain HTTP is not a secure context, so browsers withhold crypto.subtle and randomUUID.
  assert.equal(await page.evaluate(()=>isSecureContext),!process.env.KARTOTEK_TEST_HOST);
  // Forge opens in the running page like every other tab: nothing below may load a new document.
  await page.evaluate(()=>{ window.samePage = true; });
  const tab = label => page.locator('#modetabs').getByRole('tab',{name:label,exact:true});
  const answer = async (host,label) => {
    await host.locator('dialog#dlg[open]').getByRole('button',{name:label,exact:true}).click();
    await host.locator('dialog#dlg[open]').waitFor({state:'detached'});
  };
  // Switching tabs keeps the same bars on the page, so nothing flashes, and the menus stay the same.
  const everywhere = await menus();
  assert.deepEqual(await page.locator('#titlebar #menubar > *').allInnerTexts(),['File','View','Help']);
  for (const id of ['view.library','view.play']) {
    assert.equal(everywhere.View.includes(id),false);
  }
  for (const label of ['Library','Play']) await tab(label).waitFor();
  await page.evaluate(()=>{ window.bars = ['#titlebar','#modetabs','#main','#status'].map(id=>document.querySelector(id)); });
  const sameBars = () => page.evaluate(()=>window.bars.every(bar=>bar.isConnected));
  await button('Forge').click();
  await empty.waitFor();
  assert.equal(await sameBars(),true);
  assert.deepEqual(await menus(),everywhere);
  await page.waitForURL('**/app/forge/projects');
  await page.goBack();
  await page.locator('#view-home').waitFor();
  await page.goForward();
  await empty.waitFor();
  await tab('Wiki').click();
  await page.locator('#view-wiki').waitFor();
  await tab('Forge').click();
  await empty.waitFor();
  assert.equal(await tab('Forge').getAttribute('aria-selected'),'true');
  const uploading = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/v1/assets'));
  await page.getByLabel('Upload SVG symbol',{exact:false}).setInputFiles({
    name:'triangle.svg', mimeType:'image/svg+xml',
    buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 0L5 10Z"/></svg>')
  });
  await answer(page,'Upload');
  assert.equal((await uploading).status(),200);
  const asset = JSON.parse(db.prepare('SELECT metadata FROM forge_assets WHERE removed IS NULL').get().metadata);
  assert.equal(asset.name,'triangle.svg');
  await page.getByText('triangle.svg',{exact:true}).waitFor();
  await link('New project').click();
  await editor.waitFor();
  await rename('Sample divider');
  await pick('View','Dark');
  await page.locator('html[data-theme=dark]').waitFor();
  const frame = editor.contentFrame();
  await frame.locator('html[data-theme=dark]').waitFor();
  assert.equal(await frame.locator('#menubar').isVisible(),false);
  assert.deepEqual(await menus(),everywhere);
  assert.equal(await checked('View','Dark'),true);
  await frame.locator('[data-view="3d"].on').waitFor();
  await frame.locator('[data-view="2d"]').click();
  await frame.locator('[data-view="2d"].on').waitFor();
  await frame.locator('[data-view="3d"]').click();
  // The work area is chosen on the Forge row.
  const area = page.getByRole('group',{name:'Work area'});
  await area.getByRole('button',{name:'Assembly',exact:true}).click();
  await area.locator('button[aria-pressed=true]').getByText('Assembly',{exact:true}).waitFor();
  await area.getByRole('button',{name:'Labels',exact:true}).click();
  await area.locator('button[aria-pressed=true]').getByText('Labels',{exact:true}).waitFor();
  // The editor's panels are Vault panels: they open from the View menu, and drag, dock and float with the others.
  const [sets,properties,saved] = ['#setspanel','#props','#labelspanel'].map(id=>frame.locator(id));
  const user = 'sample_owner';
  const panel = label => page.locator('.dtabs .tab').filter({hasText:label});
  const drag = async (from,x,y) => {
    const box = await from.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await page.mouse.move(x,y,{steps:6});
    await page.mouse.up();
  };
  await pick('View','Saved labels panel');
  await saved.waitFor({state:'hidden'});
  await pick('View','Saved labels panel');
  await saved.waitFor();
  // Preview options is a panel too: its button opens and closes it, and it floats like the others.
  const options = frame.locator('#preview-options'), optionsButton = frame.locator('#preview-options-button');
  await optionsButton.click();
  await options.waitFor();
  assert.equal(await optionsButton.getAttribute('aria-expanded'),'true');
  assert.equal(await properties.isVisible(),true);
  assert.equal(await page.locator('[data-forge=preview]').count(),1);
  await options.locator('#preview-guides').uncheck();
  await options.locator('#preview-guides').check();
  await capture('forge-preview-options');
  const work = await page.locator('.forgework').boundingBox();
  await drag(panel('Preview options'),work.x+work.width/2,work.y+80);
  await page.locator('.dfloat [data-forge=preview]').waitFor();
  await options.waitFor();
  await optionsButton.click();
  await options.waitFor({state:'hidden'});
  await page.locator('.dfloat').waitFor({state:'detached'});
  await drag(panel('Properties'),work.x+40,work.y+60);
  const float = page.locator('.dfloat');
  await float.waitFor();
  const at = await float.boundingBox();
  await drag(panel('Sets'),at.x+at.width/2,at.y+at.height-12);
  await drag(panel('Saved labels'),at.x+at.width-12,at.y+at.height/4);
  assert.deepEqual(await float.locator('.dcol').evaluateAll(columns=>columns.map(column=>[...column.querySelectorAll('.dtabs')].map(tabs=>tabs.innerText.replace(/[^a-z ]/gi,'').trim()))),
    [['Properties','Sets'],['Saved labels']]);
  await pick('View','Card panel');
  const card = page.locator('#dock-right');
  await card.waitFor();
  // each panel shows in its place in the window and can be used there
  for (const [part,id] of [[sets,'sets'],[properties,'properties'],[saved,'saved']]) {
    const hole = page.locator(`[data-forge=${id}]`);
    const [want,got] = [await hole.boundingBox(),await part.boundingBox()];
    for (const side of ['x','y','width','height']) assert.ok(Math.abs(want[side]-got[side])<1,`${id} ${side}`);
  }
  await frame.locator('#setsearch').fill('zzz');
  await frame.locator('#setsearch').fill('');
  await drag(float.locator('.dgrip'),work.x+work.width/2,work.y+work.height-60);
  const section = async title => {
    if (await properties.locator('.pback').isVisible()) await properties.locator('.pback').click();
    await properties.locator('.srow2').filter({hasText:title}).click();
    await properties.getByRole('heading',{name:title}).waitFor();
  };
  // in a panel this low the tabs and search scroll away, so they do not cover the settings
  assert.equal(await properties.locator('.phead').evaluate(head=>getComputedStyle(head).position),'static');
  await section('Symbol');
  // a window opened in the editor shows whole, over a dimmed page
  await choose('More','Manage presets...');
  await frame.locator('#dlg[open]').waitFor();
  await page.locator('.forgeveil').waitFor();
  const dialogBox = await frame.locator('#dlg').boundingBox();
  assert.equal(await page.evaluate(({x,y,width,height})=>[[x+2,y+2],[x+width-2,y+height-2]].every(([left,top])=>document.elementFromPoint(left,top)?.matches('.forgeframe *')),dialogBox),true);
  await frame.locator('#dlg').press('Escape');
  await page.locator('.forgeveil').waitFor({state:'detached'});
  // a list of the editor closes with a click anywhere on the page
  await frame.locator('#work').click({button:'right',position:{x:30,y:30}});
  await frame.locator('#dropdown').waitFor();
  await panel('Card').click();
  await frame.locator('#dropdown').waitFor({state:'hidden'});
  // the / key opens the closed Sets panel and goes to its search
  await pick('View','Sets panel');
  await sets.waitFor({state:'hidden'});
  await frame.locator('#work').click({position:{x:30,y:30}});
  await page.keyboard.press('/');
  await sets.waitFor();
  await page.waitForFunction(()=>document.activeElement?.tagName === 'IFRAME');
  await frame.locator('#setsearch:focus').waitFor();
  await pick(user,'Save workspace...');
  await page.locator('dialog[open]').getByLabel('Workspace name').fill('Sample layout');
  await answer(page,'Save');
  await pick(user,'Forge workspace');
  await float.waitFor({state:'detached'});
  await pick(user,'Sample layout workspace');
  await float.waitFor();
  assert.equal(await checked(user,'Sample layout workspace'),true);
  assert.equal(await checked(user,'Deck building workspace'),false);
  // the other tabs keep their own panels, and cannot use these
  await tab('Search').click();
  await float.waitFor({state:'detached'});
  // only the workspace in use is checked: the Forge one on the Forge tab, the other tabs' own elsewhere
  assert.equal(await checked(user,'Sample layout workspace'),false);
  assert.equal(await checked(user,'Deck building workspace'),true);
  await open('View');
  assert.equal(await row('Sets panel').getAttribute('aria-disabled'),'true');
  await page.keyboard.press('Escape');
  // the editor stays arranged meanwhile, so coming back shows it at once
  assert.equal(await properties.evaluate(el=>el.classList.contains('away')),false);
  await pick(user,'Forge workspace');
  await sets.waitFor();
  const undo = page.locator('#titlebar button[aria-label^="Undo"]');
  const set = frame.locator('tr[data-set=demo]');
  await set.click();
  assert.ok(await set.locator('img').evaluate(img=>img.naturalWidth>0));
  const label = frame.locator('input[placeholder="Demo Set"]');
  await section('Contents and layout');
  const source = frame.locator('select:has(option[value=upload])').first();
  if (!await source.isVisible()) await properties.locator('#rows details:has(option[value=upload]) > summary').first().click();
  await source.selectOption('upload');
  // The private SVG reaches the sandboxed editor only through the host port.
  const fetchingAsset = page.waitForResponse(r => r.request().method() === 'GET' && new URL(r.url()).pathname.startsWith('/api/v1/assets/'+asset.id));
  await frame.locator('select[data-if="up"]').first().selectOption(asset.id);
  assert.equal((await fetchingAsset).status(),200);
  assert.equal((await page.request.get('/forge/editor.html')).status(),404);
  const editorSource = await page.request.get('/forge/editor.json');
  assert.match(editorSource.headers()['content-type'],/^application\/json/);
  assert.equal(editorSource.headers()['x-content-type-options'],'nosniff');
  assert.equal(await editor.evaluate(el=>el.sandbox.contains('allow-same-origin')),false);
  const inner = await (await editor.elementHandle()).contentFrame();
  assert.equal(await inner.evaluate(id=>fetchText('/api/uploads/'+id),asset.id),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 0L5 10Z"/></svg>');
  await assert.rejects(inner.evaluate(()=>fetchText('/api/uploads/not-permitted')));
  await section('Name and size');
  await label.fill('Demo label');
  await label.press('Tab');
  await page.waitForFunction(() => document.querySelector('#titlebar button[aria-label^="Undo"]')?.disabled === false);
  await undo.click();
  await frame.locator('input[placeholder="Demo Set"]:not([value="Demo label"])').waitFor();
  assert.notEqual(await label.inputValue(),'Demo label');
  await page.locator('#titlebar button[aria-label^="Redo"]').click();
  await inner.waitForFunction(() => document.querySelector('input[placeholder="Demo Set"]')?.value === 'Demo label');
  // Another tab leaves the unsaved project open behind it, without a question.
  await inner.evaluate(()=>{ window.sameEditor = true; });
  await tab('Home').click();
  await page.locator('#view-home').waitFor();
  assert.equal(await page.locator('#pagetabs').count(),1);
  assert.equal(await editor.isVisible(),false);
  await open('Help');
  await row('About Kartotek TCG').click();
  await page.locator('#view-about').waitFor();
  await page.goBack();
  await page.goBack();
  await name.waitFor();
  await page.waitForURL('**/app/forge/new');
  assert.equal(await inner.evaluate(()=>window.sameEditor),true);
  assert.equal(await label.inputValue(),'Demo label');
  // Closing it asks once, and Cancel keeps it.
  await project('All projects...');
  await answer(page,'Cancel');
  await page.locator('#view-forge .switcher:enabled').waitFor();
  await tab('Forge').click();
  await answer(page,'Cancel');
  await named('Sample divider');
  assert.equal(await inner.evaluate(()=>window.sameEditor),true);
  // Signing out from another tab asks about the open project too.
  await page.locator('#view-forge .switcher:enabled').waitFor();
  await tab('Home').click();
  await page.locator('#acct').click();
  await row('Sign out').click();
  await answer(page,'Cancel');
  await tab('Forge').click();
  await name.waitFor();
  await page.locator('#view-forge .switcher:enabled').waitFor();
  await button('Save').click();
  await page.locator('dialog#dlg[open]').getByLabel('Save to').getByText('The Kartotek server').waitFor();
  const creating = requests('POST');
  await answer(page,'Save');
  const created = await creating;
  assert.equal(created.status(),200);
  const doc = await created.json();
  assert.equal(doc.kind,'project');
  assert.equal(doc.parameters.tabs.label.doc.name,'Demo label');
  const route = '/app/forge/design/'+doc.id;
  const api = '/api/v1/designs/'+doc.id;
  await page.waitForURL('**'+route);
  assert.equal(await sameBars(),true);
  // A narrow window changes to the phone layout and back without reloading the open project.
  await page.setViewportSize({width:600,height:900});
  await page.locator('#pbar').waitFor();
  await page.setViewportSize({width:1440,height:960});
  await page.locator('#titlebar').waitFor();
  assert.equal(await inner.evaluate(()=>window.sameEditor),true);
  await capture('forge-desktop');
  await rename('Divider revision');
  const saving = requests('PATCH');
  await button('Save').click();
  const updated = await (await saving).json();
  assert.equal(updated.name,'Divider revision');
  assert.notEqual(updated.revision,doc.revision);
  await project('All projects...');
  await link(updated.name).click();
  await page.waitForURL('**'+route);
  await editor.waitFor();
  await named('Divider revision');
  assert.equal(await label.inputValue(),'Demo label');
  // Discarding returns to the last saved version, and a new project starts clean.
  await section('Name and size');
  await label.fill('Thrown away');
  await label.press('Tab');
  await pick('File','New Forge project');
  await answer(page,'Discard changes');
  await page.waitForURL('**/app/forge/new');
  await named('New project');
  await page.goBack();
  await page.waitForURL('**'+route);
  await named('Divider revision');
  await editor.waitFor();
  assert.equal(await label.inputValue(),'Demo label');
  assert.equal(await page.evaluate(()=>window.samePage),true);
  await computerFiles();
  await owner.setOffline(true);
  await rename('Offline edit');
  await button('Save').click();
  await page.getByText('Save failed.',{exact:false}).waitFor();
  await named('Offline edit');
  await owner.setOffline(false);
  const retry = requests('PATCH');
  await button('Save').click();
  assert.equal((await retry).status(),200);
  const identity = await admin.request.get('/api/v1/me');
  const account = {'x-kartotek-account':(await identity.json()).userId};
  assert.equal((await admin.request.get('/api/v1/assets/'+asset.id,{headers:account})).status(),404);
  assert.equal((await admin.request.get(api,{headers:account})).status(),404);
  assert.deepEqual((await (await admin.request.get('/api/v1/designs',{headers:account})).json()).items,[]);
  await admin.goto(route);
  // The first admin lands on the server setup, over the tab they asked for.
  await admin.locator('#modetabs').getByRole('tab',{name:'Forge',exact:true}).click();
  await admin.getByText('Forge is unavailable',{exact:false}).waitFor();
  assert.equal(await admin.locator('iframe').count(),0);
  const mobile = await page.context().newPage();
  mobile.setDefaultTimeout(12000);
  mobile.on('pageerror', e => errors.push(e.message));
  await mobile.setViewportSize({width:390,height:844});
  await mobile.goto(route);
  await rename('Mobile edit',mobile);
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  await mobile.getByRole('button',{name:'Menu',exact:true}).click();
  await mobile.locator('.pmenu summary').getByText('View',{exact:true}).click();
  await mobile.locator('.pmenu').getByRole('button',{name:'Light',exact:true}).click();
  await mobile.locator('html[data-theme=light]').waitFor();
  await mobile.locator('.pmenu').waitFor({state:'detached'});
  const small = mobile.frameLocator('iframe[title="Forge project editor"]');
  const preview = await small.locator('#work').boundingBox();
  for (const id of ['#setspanel','#props','#labelspanel']) await small.locator(id).waitFor();
  assert.ok(preview && preview.width > 250 && preview.height > 140, JSON.stringify(preview));
  await mobile.getByRole('button',{name:'Save',exact:true}).click();
  await mobile.getByText('Saved at',{exact:false}).waitFor();
  await mobile.bringToFront();
  if (process.env.KARTOTEK_SCREENSHOTS) await mobile.screenshot({path:resolve(process.env.KARTOTEK_SCREENSHOTS,'forge-mobile.png')});
  await page.bringToFront();
  await rename('Stale edit');
  const stale = requests('PATCH');
  await button('Save').click();
  assert.equal((await stale).status(),409);
  await page.getByText('Save failed.',{exact:false}).waitFor();
  await named('Stale edit');
  await project('All projects...',mobile);
  await mobile.getByRole('button',{name:'Delete',exact:true}).click();
  await answer(mobile,'Delete');
  await mobile.getByText('No projects here.',{exact:false}).waitFor();
  const deleting = mobile.waitForResponse(r => r.request().method() === 'DELETE' && r.url().endsWith('/api/v1/assets/'+asset.id));
  await mobile.getByRole('button',{name:'Delete symbol',exact:true}).click();
  await answer(mobile,'Delete');
  assert.equal((await deleting).status(),204);
  await mobile.getByText('triangle.svg',{exact:true}).waitFor({state:'detached'});
  assert.equal((await owner.request.post('/api/logout',{headers})).status(),200);
  await page.bringToFront();
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.getByText('You no longer have access',{exact:false}).waitFor();
  assert.equal(await editor.count(),0);
  assert.deepEqual(errors,[]);
  console.log('Hosted desktop/mobile CRUD, dirty cancel, history, shared menus, dialogs, project files, theme, workspaces, undo, isolation, stale write and revocation passed');
} finally {
  await browser.close();
  await app.close();
  db.close();
  rmSync(dir,{recursive:true,force:true});
}
