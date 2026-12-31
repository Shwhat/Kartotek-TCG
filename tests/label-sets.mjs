// Labels in Forge: parts of automatic labels turned off and changed, label sets with the label editor, the print sheet, and a card in the 3D preview.
import {cardInsertStatement} from './apps/server/src/database.js';
import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

assert.equal(process.env.NODE_ENV, 'test');
const dir = mkdtempSync(resolve(tmpdir(), 'kartotek-label-sets-'));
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
  // a stand-in for the pictures, which come from Scryfall
  const drawn = (width,height,fill) => page.evaluate(([w,h,color]) => {
    const canvas = Object.assign(document.createElement('canvas'),{width:w,height:h}), ctx = canvas.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0,0,w,h);
    ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(w/2,h*.4,w*.22,0,7); ctx.fill();
    return canvas.toDataURL('image/png').split(',')[1];
  },[width,height,fill]).then(data => Buffer.from(data,'base64'));
  const art = await drawn(626,457,'#2b4c7e'), full = await drawn(745,1040,'#5a2d6d');
  await context.route(/\/api\/card-images\/|cards\.scryfall\.io|\/pictures\//, route =>
    route.fulfill({contentType:'image/png',body:route.request().url().includes('art_crop') ? art : full}));
  const button = name => page.getByRole('button',{name,exact:true});
  const dialog = page.locator('dialog#dlg[open]');
  const tab = name => page.getByRole('tablist',{name:'Labels',exact:true}).getByRole('tab',{name}).click();
  const pick = async (scope,name,option) => {
    await scope.getByRole('button',{name:new RegExp('^'+name+'[:,]')}).click();
    await page.getByRole('option',{name:option,exact:true}).click();
  };
  const capture = async name => { if (process.env.KARTOTEK_SCREENSHOTS) { await page.waitForTimeout(300); await page.screenshot({path:resolve(process.env.KARTOTEK_SCREENSHOTS,name+'.png')}); } };

  // automatic labels: a part left out on every label, and one label changed
  await page.goto('/app/forge/projects');
  await page.getByRole('navigation',{name:'Forge pages'}).getByRole('link',{name:'Labels',exact:true}).click();
  await page.waitForURL('**/app/forge/labels');
  const auto = page.getByRole('region',{name:'Labels',exact:true});
  await auto.locator('.labelrow').first().waitFor();
  await page.locator('.labelparts').getByLabel('List of the cards',{exact:true}).uncheck();
  const name = (await auto.locator('.labelrow b').first().innerText()).trim();
  await page.getByRole('button',{name:`Edit ${name}`,exact:true}).click();
  await dialog.getByLabel('Text in the top band text',{exact:true}).fill('MY WORDS');
  await capture('edit-label');
  await button('Close').click();
  await page.waitForTimeout(1200);
  const kept = (await (await page.request.get('/api/prefs')).json()).labelCards;
  assert.equal(kept.parts.names,false);
  assert.ok(JSON.stringify(kept.edits).includes('MY WORDS'));
  await capture('auto');

  // the automatic labels go to the print sheet as they look now
  await button('Add to print sheet').click();
  await tab(/^Print sheet/);
  const sheet = page.getByRole('region',{name:'Print sheet',exact:true});
  await sheet.locator('.sheetline').first().waitFor();
  const first = await sheet.locator('.sheetline').count();
  assert.ok(first >= 3);
  await sheet.getByRole('button',{name:'Clear...',exact:true}).click();
  await dialog.getByRole('button',{name:'Clear',exact:true}).click();
  await page.getByText('No labels to print yet',{exact:false}).waitFor();

  // a label set, made the way a custom set is
  await tab('Label sets');
  await button('New label set...').click();
  await dialog.getByLabel('Name').fill('Trade boxes');
  await dialog.getByRole('button',{name:'Create set',exact:true}).click();
  const fields = page.getByRole('region',{name:'Label fields',exact:true});
  const work = page.getByRole('region',{name:'Label',exact:true});
  await fields.getByLabel('Name',{exact:true}).fill('Trade binder');
  const stage = work.locator('.labelstage');
  await stage.locator('.labelpart').first().waitFor();
  await capture('editor-new');
  const saved = async () => { await work.getByText('Saved',{exact:true}).waitFor(); await page.waitForTimeout(900); await work.getByText('Saved',{exact:true}).waitFor();
    const {id: set} = (await (await page.request.get('/api/label-sets')).json())[0]; return (await (await page.request.get(`/api/label-sets/${set}/labels`)).json()); };

  // text: written, styled, moved with the mouse, resized, and undone in one step
  await button('Add text').click();
  await fields.locator('#li-text').fill('Only good cards');
  await fields.getByLabel('Letter height').fill('6');
  await fields.getByLabel('Bold').check();
  await fields.getByLabel('Part name').fill('Motto');
  const part = stage.locator('.labelpart[data-part=Motto]');
  const before = await part.boundingBox();
  await page.mouse.move(before.x + before.width/2, before.y + before.height/2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width/2 + 7, before.y + before.height/2 + 60,{steps:5});
  await page.mouse.move(before.x + before.width/2 + 13, before.y + before.height/2 + 100,{steps:5});
  await page.mouse.up();
  const after = await part.boundingBox();
  assert.ok(after.y > before.y + 80, `${before.y} ${after.y}`);
  await page.keyboard.press('Control+z');
  assert.ok(Math.abs((await part.boundingBox()).y - before.y) < 2);
  await page.keyboard.press('Control+y');
  assert.ok(Math.abs((await part.boundingBox()).y - after.y) < 2);
  const corner = await part.locator('.labelhandle.se').boundingBox();
  await page.mouse.move(corner.x + 5, corner.y + 5);
  await page.mouse.down();
  await page.mouse.move(corner.x - 40, corner.y + 25,{steps:5});
  await page.mouse.up();
  assert.ok((await part.boundingBox()).width < after.width - 30);
  await page.keyboard.press('ArrowRight');

  // a picture of any card, a shape behind everything, a part turned off and one deleted
  await button('Add picture...').click();
  await dialog.getByLabel('Find a card for its art').fill('wrath');
  await dialog.getByLabel('Find a card for its art').press('Enter');
  await dialog.getByTitle(/Wrath of God/).click();
  await stage.locator('.labelpart[data-part="Wrath of God"]').waitFor();
  await button('Add shape').click();
  await fields.getByLabel('Fill color').fill('#8a1538');
  await fields.getByRole('button',{name:'Move Shape back',exact:true}).click();
  await capture('editor');
  const names = (await saved())[0].design.items.map(item => item.name);
  assert.ok(names.indexOf('Shape') < names.indexOf('Wrath of God'), names.join());
  await fields.getByLabel('Show Motto').uncheck();
  assert.equal(await part.count(),0);
  await fields.getByLabel('Show Motto').check();
  const count = await stage.locator('.labelpart').count();
  await fields.getByRole('button',{name:'Delete Shape',exact:true}).click();
  assert.equal(await stage.locator('.labelpart').count(),count - 1);
  const label = (await saved())[0];
  assert.equal(label.name,'Trade binder');
  const motto = label.design.items.find(item => item.name === 'Motto');
  assert.deepEqual([motto.text,motto.size,motto.bold,motto.on],['Only good cards',6,true,true]);

  // a second label in another size; nothing is lost when the label or the page changes at once
  await button('Duplicate').click();
  await page.locator('.labelthumb').nth(1).waitFor();
  await pick(fields,'Size','Toploaders, sideways');
  await fields.getByLabel('Name',{exact:true}).fill('Wide one');
  await page.locator('.labelthumb').first().click();
  assert.equal(await fields.getByLabel('Name',{exact:true}).inputValue(),'Trade binder');
  await page.locator('.labelthumb').nth(1).click();
  assert.equal(await fields.getByLabel('Name',{exact:true}).inputValue(),'Wide one');
  await fields.getByLabel('Name',{exact:true}).fill('Wide two');
  await page.locator('#modetabs').getByRole('tab',{name:'Search',exact:true}).click();
  // labels are not cards
  await page.waitForTimeout(500);
  for (const word of ['Trade','Wide','Motto']) assert.equal((await (await page.request.get(`/api/cards?q=${word}`)).json()).cards?.length ?? 0,0);
  await page.locator('#modetabs').getByRole('tab',{name:'Forge',exact:true}).click();
  await page.locator('.labelthumb').nth(1).getByText('Wide two').waitFor();
  const both = await saved();
  const band = both[1].design.items.find(item => item.name === 'Top band');
  assert.ok(Math.abs(band.width - 100) < 0.01, String(band.width));
  assert.deepEqual(both.map(item => [item.name,item.design.width,item.design.height]),[['Trade binder',67,100],['Wide two',100,83]]);

  // the print sheet: chosen labels, how many of each, and pages for each size
  await tab(/^Print sheet/);
  await pick(sheet,'Add from a set','Trade boxes');
  await page.getByRole('button',{name:'Add Trade binder',exact:true}).click();
  await page.getByRole('button',{name:'Add Wide two',exact:true}).click();
  await sheet.locator('.sheetline').nth(1).waitFor();
  for (let more = 0; more < 6; more++) await sheet.getByRole('button',{name:'Add one Trade binder',exact:true}).click();
  await page.getByText('8 to print').waitFor();
  await capture('sheet');
  const [download] = await Promise.all([page.waitForEvent('download'),button('Export PDF').click()]);
  assert.equal(download.suggestedFilename(),'labels.pdf');
  const doc = await PDFDocument.load(readFileSync(await download.path()));
  // six of the first size on a page, and the wide one on a page of its own
  assert.equal(doc.getPageCount(),3);
  if (process.env.KARTOTEK_SCREENSHOTS) await download.saveAs(resolve(process.env.KARTOTEK_SCREENSHOTS,'label-sheet.pdf'));
  // the sheet is kept with the account and follows changes to the label
  await page.reload();
  await tab(/^Print sheet/);
  await page.getByText('8 to print').waitFor();
  await page.getByRole('button',{name:'Edit Wide two',exact:true}).click();
  await fields.getByLabel('Name',{exact:true}).fill('Wide three');
  await saved();
  await tab(/^Print sheet/);
  await sheet.locator('.sheetline').getByText('Wide three').waitFor();

  // a new 3D project shows the card chosen from the database
  await page.goto('/app/forge/new');
  await page.locator('.forgemenus').waitFor();
  const editor = async () => { const inside = await (await page.waitForSelector('iframe[title="Forge project editor"]')).contentFrame(); await inside.waitForFunction(() => typeof PROJECT !== 'undefined' && !!PROJECT); return inside; };
  const frame = await editor();
  await frame.waitForFunction(() => !!VIEW_MODEL);
  await frame.evaluate(() => { setWorkView('assembly'); showPreviewOptions(true); });
  const shown = frame.locator('select[data-p="drawers.cardImage"]');
  await shown.waitFor();
  await shown.selectOption('choose');
  await dialog.getByLabel('Find a card for its art').fill('counter');
  await dialog.getByLabel('Find a card for its art').press('Enter');
  await dialog.getByTitle(/Counterspell/).click();
  await frame.waitForFunction(() => !!CARD_TEXTURES.get('card:counter'));
  assert.deepEqual(await frame.evaluate(() => [projectDesign('drawers').drawers.cardImage,projectDesign('drawers').drawers.cardImageName,document.querySelector('select[data-p="drawers.cardImage"]').selectedOptions[0].textContent]),['card:counter','Counterspell','Counterspell']);
  await page.waitForTimeout(1500);
  assert.ok(await frame.evaluate(() => V3.group.children.some(m => m.userData.previewSource?.cardSurface === 'card' && m.material.map === CARD_TEXTURES.get('card:counter'))));
  await capture('preview-card');
  // it is still there after saving and opening the project again
  await button('Save').click();
  await dialog.getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForURL('**/app/forge/design/**');
  await page.reload();
  await page.locator('.forgemenus').waitFor();
  const again = await editor();
  await again.waitForFunction(() => projectDesign('drawers').drawers.cardImage === 'card:counter');

  // a set is deleted with its labels, and leaves the print sheet
  await page.setViewportSize({width:390,height:844});
  await page.goto('/app/forge/labels');
  await tab('Label sets');
  await stage.locator('.labelpart').first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.ok((await page.locator('.labelsview>.seg').boundingBox()).height < 60);
  await capture('phone-editor');
  await stage.scrollIntoViewIfNeeded();
  await capture('phone-stage');
  await tab(/^Print sheet/);
  await sheet.locator('.sheetline').first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await capture('phone-sheet');
  await tab('Label sets');
  await button('Delete set...').click();
  await dialog.getByRole('button',{name:'Delete set',exact:true}).click();
  await page.getByText('No label sets yet',{exact:false}).waitFor();
  await tab(/^Print sheet/);
  await page.getByText('No labels to print yet',{exact:false}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('Automatic label changes, label sets, the label editor, the print sheet and a card in the 3D preview passed.');
} finally {
  await browser.close();
  await app.close();
  db.close();
  rmSync(dir,{recursive:true,force:true});
}
