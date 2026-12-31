// Sets of 3D labels: made in the Forge editor, opened again, filled from automatic labels and from a project, and printed from the 3D print sheet.
import {cardInsertStatement} from './apps/server/src/database.js';
import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { inflateRawSync } from 'node:zlib';

/** The files of a ZIP as text, by name. */
async function zipText(bytes) {
  const files = new Map();
  let at = bytes.readUInt32LE(bytes.lastIndexOf(Buffer.from('PK\x05\x06')) + 16);
  while (bytes.readUInt32LE(at) === 0x02014b50) {
    const method = bytes.readUInt16LE(at+10), size = bytes.readUInt32LE(at+20), name = bytes.readUInt16LE(at+28), local = bytes.readUInt32LE(at+42);
    const start = local + 30 + bytes.readUInt16LE(local+26) + bytes.readUInt16LE(local+28), data = bytes.subarray(start,start+size);
    files.set(bytes.toString('utf8',at+46,at+46+name),(method ? inflateRawSync(data) : data).toString('utf8'));
    at += 46 + name + bytes.readUInt16LE(at+30) + bytes.readUInt16LE(at+32);
  }
  return files;
}

assert.equal(process.env.NODE_ENV, 'test');
const dir = mkdtempSync(resolve(tmpdir(), 'kartotek-label-sets-3d-'));
const databasePath = resolve(dir, 'test.sqlite');
const db = new DatabaseSync(databasePath);
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  databasePath, passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false
});
const browser = await chromium.launch();
try {
  const baseURL = await app.listen({host:'127.0.0.1', port:0});
  const context = await browser.newContext({baseURL, viewport:{width:1440,height:960}, deviceScaleFactor:Number(process.env.KARTOTEK_SCALE ?? 1)});
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  const headers = {'x-mana-vault':'1'};
  assert.equal((await (await browser.newContext({baseURL})).request.post('/api/signup',{headers,data:{name:'sample_admin',password:'synthetic test'}})).status(),200);
  assert.equal((await page.request.post('/api/signup',{headers,data:{name:'sample_owner',password:'synthetic test'}})).status(),200);
  const {id} = await (await page.request.post('/api/collections',{headers,data:{name:'Sample binder'}})).json();
  const insert = cardInsertStatement(db), own = db.prepare("INSERT INTO collection_cards(collection_id,card_id,foil,condition,language,proxy,quantity) VALUES(?,?,0,'NM','en',0,?)");
  for (const [key,name,cost,value,type,text,color,set,setName,number,rarity,count] of [
    ['bolt','Lightning Bolt','{R}',1,'Instant','Lightning Bolt deals 3 damage to any target.','R','m10','Magic 2010','146','common',4],
    ['counter','Counterspell','{U}{U}',2,'Instant','Counter target spell.','U','mh2','Modern Horizons 2','267','uncommon',2],
    ['wrath','Wrath of God','{2}{W}{W}',4,'Sorcery','Destroy all creatures.','W','2xm','Double Masters','39','rare',1],
  ]) {
    insert.run(key,'o-'+key,name,cost,value,type,text,color,color,'{}',set,setName,number,rarity,null,'2024-01-01',null);
    own.run(id,key,count);
  }
  db.exec("UPDATE cards SET image_url = 'https://cards.scryfall.io/normal/front/0/0/00000000-0000-0000-0000-00000000000' || (rowid % 10) || '.jpg'");
  await page.goto('/app/library');
  const button = name => page.getByRole('button',{name,exact:true});
  const dialog = page.locator('dialog#dlg[open]');
  const tab = name => page.getByRole('tablist',{name:'Labels',exact:true}).getByRole('tab',{name}).click();
  const pick = async (scope,name,option) => {
    await scope.getByRole('button',{name:new RegExp('^'+name+'[:,]')}).click();
    await page.getByRole('option',{name:option,exact:true}).click();
  };
  const capture = async name => { if (process.env.KARTOTEK_SCREENSHOTS) { await page.waitForTimeout(300); await page.screenshot({path:resolve(process.env.KARTOTEK_SCREENSHOTS,name+'.png')}); } };

  const editor = () => page.frames().find(item => item !== page.mainFrame() && item.url() === 'about:srcdoc');
  const ready = async () => { await page.locator('.forgework').waitFor(); await page.locator('.forgesave, .forgeacts').getByRole('button',{name:'Save',exact:true}).and(page.locator(':enabled')).waitFor({timeout:30000}); };
  const save = async () => { await button('Save').click(); await page.getByText(/^Saved at /).waitFor({timeout:30000}); };
  const menu = async (name,item) => {
    await page.locator('.forgemenus').getByRole('button',{name:new RegExp('^'+name)}).click();
    await page.locator('#dropdown .dd').getByText(item,{exact:true}).click();
  };
  const sets = page.getByRole('region',{name:'Label sets',exact:true});
  const setNames = kind => page.evaluate(async () => (await (await fetch('/api/label-sets')).json())).then(list => list.filter(set => set.kind === kind));
  const labelsOf = id => page.evaluate(async key => (await (await fetch(`/api/label-sets/${key}/content`)).json()),id);

  // a new 3D set opens the editor with a first label, without the drawers of a project
  await page.goto('/app/forge/labels');
  await tab('Label sets');
  await button('New label set...').click();
  await dialog.getByLabel('Name',{exact:true}).fill('Solid labels');
  await pick(dialog,'Labels for','3D printing');
  await button('Create set').click();
  await page.waitForURL(/forge\/labels\/[\w-]+$/);
  await ready();
  const [made] = await setNames('3d');
  assert.equal(made.labelCount,0);
  assert.deepEqual(await page.getByRole('group',{name:'Work area'}).getByRole('button').allInnerTexts(),['Labels']);
  assert.deepEqual(await editor().evaluate(() => [...document.querySelectorAll('[data-property-tab]')].map(tab => tab.textContent)),['Labels']);
  await editor().evaluate(() => commit(() => { const item = textItem('custom',L.text.slot); item.lines = [{src:'custom',text:'BURN'}]; L.arr.rows = [row(item)]; L.arr.id = 'custom'; }));
  await menu('New','Divider');
  await page.getByRole('group',{name:'Work area'}).getByRole('button',{name:'Dividers',exact:true}).waitFor();
  await menu('More','Rename divider...');
  await editor().locator('#dlg input[name=name]').fill('Behind burn');
  await editor().locator('#dlg').getByRole('button',{name:'Rename',exact:true}).click();
  await page.waitForTimeout(700);
  await capture('solid-editor');
  await save();
  let content = await labelsOf(made.id);
  assert.deepEqual(content.labels.map(label => [label.name,label.design.doc.kind]),[['Label 1','label'],['Behind burn','divider']]);
  assert.ok(content.labels.every(label => label.design.picture.length > 500));
  const ids = content.labels.map(label => label.id);
  // Ctrl+S in the editor saves the set, and the labels keep their ids
  await editor().evaluate(() => commit(() => { L.size.h = 90; }));
  await page.waitForTimeout(700);
  await editor().locator('#prop-search').press('Control+s');
  for (let turn = 0; turn < 40 && (await labelsOf(made.id)).labels[1].design.doc.size.h !== 90; turn++) await page.waitForTimeout(250);
  await ready();
  content = await labelsOf(made.id);
  assert.deepEqual(content.labels.map(label => [label.id,label.design.doc.size.h]),[[ids[0],100],[ids[1],90]]);

  // looking at another label is no change, so the way back asks nothing
  await page.getByRole('group',{name:'Work area'}).getByRole('button',{name:'Labels',exact:true}).click();
  await editor().waitForFunction(() => PROJECT.active === 'label');
  await page.waitForTimeout(700);
  await button('Label sets').click();
  await page.waitForURL('**/app/forge/labels');
  await sets.locator('.labelthumb').nth(1).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('.labelthumb img')].every(image => image.naturalWidth > 0));
  await capture('solid-set');
  await sets.locator('.labelthumb').nth(1).click();
  await button('Edit in 3D').click();
  await ready();
  assert.deepEqual(await editor().evaluate(() => [L.kind,PROJECT.tabs.divider.name,L.size.h,designList('label').length]),['divider','Behind burn',90,1]);
  // an unsaved change is asked about
  await editor().evaluate(() => commit(() => { L.size.h = 95; }));
  await button('Label sets').click();
  await dialog.getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForURL('**/app/forge/labels');
  assert.equal((await labelsOf(made.id)).labels[1].design.doc.size.h,95);

  // copies, and adding to the print sheet
  await sets.locator('.labelthumb').first().click();
  await button('Duplicate').click();
  await sets.locator('.labelthumb').nth(2).waitFor();
  await button('Add all 3 to the print sheet').click();
  await button('New label').click();
  await ready();
  await editor().waitForFunction(() => designList('label').length === 3);
  // without its last divider the set shows labels only
  await page.getByRole('group',{name:'Work area'}).getByRole('button',{name:'Dividers',exact:true}).click();
  page.once('dialog',question => void question.accept());
  await menu('More','Delete divider...');
  await page.getByRole('group',{name:'Work area'}).getByRole('button',{name:'Dividers',exact:true}).waitFor({state:'detached'});
  assert.deepEqual(await editor().evaluate(() => [L.kind,propertyTab(),designList('label').length]),['label','label',3]);
  await button('Label sets').click();
  await dialog.getByRole('button',{name:'Discard changes',exact:true}).click();
  await page.waitForURL('**/app/forge/labels');

  // automatic labels become 3D labels of the same set
  await tab('Automatic labels');
  await page.locator('.labelrow').first().waitFor();
  await button('3D print in Forge...').click();
  await pick(dialog,'Put them in','Solid labels');
  await capture('solid-from-automatic');
  await button('Open in Forge').click();
  await page.getByText(/^Added \d+ dividers/).waitFor({timeout:30000});
  await ready();
  await save();
  content = await labelsOf(made.id);
  assert.ok(content.labels.length > 4 && ids.every(id => content.labels.some(label => label.id === id)));
  await capture('solid-automatic');
  await button('Label sets').click();
  await page.waitForURL('**/app/forge/labels');

  // labels of a project with other colors go to a new set
  await page.getByRole('navigation',{name:'Forge pages'}).getByRole('link',{name:'3D projects',exact:true}).click();
  await page.getByRole('link',{name:'New project',exact:true}).click();
  await ready();
  await editor().evaluate(() => { PREFS.palette[0].color = '#123456'; });
  await menu('More','Add to a 3D label set...');
  await pick(dialog,'Add','All labels and dividers');
  await pick(dialog,'Put them in','New 3D label set');
  await dialog.getByLabel('Name of a new set',{exact:true}).fill('From a project');
  await capture('solid-from-project');
  await dialog.getByRole('button',{name:'Add',exact:true}).click();
  await page.getByText('2 designs added to From a project').waitFor({timeout:30000});
  const other = (await setNames('3d')).find(set => set.name === 'From a project');
  assert.equal(other.labelCount,2);
  await page.getByRole('button',{name:/^Project: /}).click();
  await page.locator('#dropdown .dd').getByText('Paper labels...',{exact:true}).click();
  await dialog.getByRole('button',{name:'Discard changes',exact:true}).click().catch(() => undefined);
  await page.waitForURL('**/app/forge/labels');

  // the 3D print sheet takes labels of both sets, and makes one file with every copy
  await tab(/^Print sheet/);
  await page.getByRole('group',{name:'Print on'}).getByRole('button',{name:/^3D/}).click();
  const sheet = page.getByRole('region',{name:'3D print sheet',exact:true});
  await pick(sheet,'Add from a set','From a project');
  await sheet.getByRole('button',{name:/^Add all/}).click();
  await sheet.locator('.sheetline').nth(4).waitFor();
  assert.equal(await sheet.locator('.sheetline').count(),5);
  await sheet.locator('.sheetline').first().getByRole('button',{name:/^Add one /}).click();
  await sheet.getByText('6 to print',{exact:true}).waitFor();
  await capture('solid-sheet');
  const print = page.getByRole('region',{name:'Print 3D labels',exact:true});
  const file = async () => {
    const [download] = await Promise.all([page.waitForEvent('download',{timeout:90000}),print.getByRole('button',{name:'Export',exact:true}).click()]);
    return {name:download.suggestedFilename(),bytes:readFileSync(await download.path())};
  };
  const standard = await file();
  assert.match(standard.name,/6 labels.*\.3mf$/);
  const parts = await zipText(standard.bytes);
  const model = parts.get('3D/3dmodel.model');
  assert.ok(model.toLowerCase().includes('#123456'));
  assert.equal(model.match(/<item /g).length,6);
  await page.locator('.forgehidden').waitFor({state:'detached'});
  await pick(print,'File','ZIP with one STL for each label');
  const zip = await zipText((await file()).bytes);
  assert.equal(zip.size,5);
  assert.equal([...zip.keys()].filter(name => name.startsWith('2x ')).length,1);
  const kept = () => page.evaluate(async () => (await (await fetch('/api/label-sheet')).json()).reduce((sum,line) => sum + line.count,0));
  for (let turn = 0; turn < 40 && await kept() !== 6; turn++) await page.waitForTimeout(250);
  await page.reload();
  await tab(/^Print sheet/);
  await sheet.getByText('6 to print',{exact:true}).waitFor();
  await sheet.getByRole('button',{name:/^Edit /}).first().click();
  await button('Edit in 3D').waitFor();

  // another account prints from the set, without the ways to change it
  const guest = await browser.newContext({baseURL});
  assert.equal((await guest.request.post('/api/signup',{headers,data:{name:'sample_guest',password:'synthetic test'}})).status(),200);
  const theirs = await guest.newPage();
  await theirs.goto(`/app/forge/labels/${made.id}`);
  await theirs.getByRole('alert').getByText(/Only the account that made this label set/).waitFor();
  await theirs.goto('/app/forge/labels');
  await theirs.getByRole('tab',{name:'Label sets'}).click();
  await theirs.locator('.navitem').getByText('Solid labels',{exact:true}).click();
  await theirs.getByRole('button',{name:'Add to print sheet',exact:true}).waitFor();
  assert.equal(await theirs.getByRole('button',{name:'Edit in 3D'}).count(),0);
  await guest.close();

  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await capture('solid-phone');
  assert.deepEqual(errors,[]);
  console.log('Sets of 3D labels: the editor, automatic labels, labels of a project, the 3D print sheet and its files passed.');
} finally {
  await browser.close();
  await app.close();
  db.close();
  rmSync(dir,{recursive:true,force:true});
}
