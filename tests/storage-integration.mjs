import {cardInsertStatement} from './apps/server/src/database.js';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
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
  const button=name=>page.getByRole('button',{name,exact:true});
  const dialog=page.getByRole('dialog',{name:'Storage and labels'});
  const get=name=>dialog.getByRole(name==='Quantity'?'spinbutton':['Location name','Label text'].includes(name)?'textbox':'combobox',{name,exact:true});
  const evidence=process.env.KARTOTEK_EVIDENCE;
  const photo=async name=>{if(evidence)await page.screenshot({path:resolve(evidence,name+'.png')});};
  const collection=await page.request.post('/api/collections',{headers,data:{name:'Synthetic binder'}});
  const {id}=await collection.json();
  cardInsertStatement(db).run('sage','oracle','Sage','{G}',1,'Creature','Destroy target artifact.',
    'G','G','{}','tst','Test Set','1','uncommon',null,'2024-01-01',null);
  db.prepare("INSERT INTO collection_cards(collection_id,card_id,foil,condition,language,proxy,quantity) VALUES(?,?,0,'NM','en',0,12)").run(id,'sage');
  db.prepare("UPDATE cards SET price_usd=1.25 WHERE id='sage'").run();
  const assigned=()=>db.prepare('SELECT coalesce(sum(quantity),0) n FROM physical_library_locations').get().n;
  await page.goto('/app/library');
  await button('Storage & labels').click();
  await get('Collection').selectOption(id);
  await dialog.getByText(/USD 1.25 from scryfall/).waitFor();
  await dialog.locator('summary').click();
  await get('Location name').fill('Box A');
  await button('Create location').click();
  await get('To').selectOption({label:'Box A'});
  await get('Quantity').fill('4');
  await button('Preview move').click();
  await button('Move cards').waitFor();
  assert.equal(assigned(),0);
  await photo('storage-preview');
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await button('Storage & labels').click();
  await get('Collection').selectOption(id);
  await get('To').selectOption({label:'Box A'});
  await get('Quantity').fill('4');
  await button('Preview move').click();
  await button('Move cards').waitFor();
  await photo('storage-phone');
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await button('Move cards').click();
  await dialog.getByText(/Assignment recorded/).waitFor();
  assert.equal(assigned(),4);
  await get('From').selectOption({label:'Box A'});
  await button('Create label in Forge').click();
  await page.waitForURL('**/app/forge/new');
  await page.setViewportSize({width:1440,height:960});
  // The card chosen in the Library arrives with its text filled in.
  await page.waitForFunction(()=>document.querySelector('.storage-tools input')?.value.includes('Sage'));
  assert.equal(await get('Label text').inputValue(),'320 SAG TST 1 / Sage / Box A / 12');
  await get('Label text').fill('Box A');
  await photo('storage-label');
  await button('Add text row').click();
  await dialog.waitFor({state:'hidden'});
  // From the Drawers view, the label is shown once the text is added.
  const view=name=>page.locator('#view-forge').getByRole('button',{name,exact:true});
  await view('Drawers').click();
  await button('New').click();
  await page.locator('#dropdown .dd').getByText('Labels from a collection...',{exact:true}).click();
  await get('Collection').selectOption(id);
  await button('Suggest text').click();
  await page.waitForFunction(()=>document.querySelector('.storage-tools input')?.value.includes('Sage'));
  await button('Add text row').click();
  await dialog.waitFor({state:'hidden'});
  await page.waitForFunction(()=>[...document.querySelectorAll('#view-forge button.on, #view-forge button[aria-pressed=true]')].some(b=>b.textContent==='Labels'));
  await button('Save').click();
  await page.locator('dialog#dlg[open]').getByLabel('Project name').fill('Storage sample');
  await page.locator('dialog#dlg[open]').getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForURL('**/app/forge/design/*');
  await button('New').click();
  await page.locator('#dropdown .dd').getByText('Labels from a collection...',{exact:true}).click();
  for(const format of ['3mf','stl']){
    await get('Saved design').selectOption(format);
    const [download]=await Promise.all([page.waitForEvent('download'),button('Export saved design').click()]);
    const bytes=readFileSync(await download.path());
    const hash=createHash('sha256').update(bytes).digest('hex');
    await dialog.getByRole('status').filter({hasText:hash}).waitFor();
    const manifest=JSON.parse(await dialog.locator('pre').textContent());
    assert.equal(manifest.sha256,hash);
    assert.equal(manifest.options.format,format);
    assert.ok(manifest.engine && manifest.partManifest.length>0);
    assert.ok(manifest.assets.some(a=>a.id.startsWith('/fonts/')&&a.sha256.length===64));
    assert.equal(manifest.entries.length,format==='3mf'?3:0);
    assert.ok(manifest.entries.every(e=>e.sha256.length===64 && e.byteLength>0));
    assert.equal(assigned(),4);
    if(evidence)writeFileSync(resolve(evidence,'storage-sample.'+format+'.json'),JSON.stringify(manifest,null,2));
    if(evidence)await download.saveAs(resolve(evidence,'storage-sample.'+format));
  }
  assert.deepEqual(errors,[]);
  console.log('Preview, explicit move, editable label, hosted save and verified 3MF/STL downloads passed.');
} finally {
  await browser.close();
  await app.close();
  db.close();
  rmSync(dir,{recursive:true,force:true});
}
