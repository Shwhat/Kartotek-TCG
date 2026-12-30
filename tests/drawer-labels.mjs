// Drawer labels: made from the Library in the chosen order, printed as a PDF, and sent to Forge as dividers or front labels.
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
const dir = mkdtempSync(resolve(tmpdir(), 'kartotek-labels-'));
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
  // the first account is the admin, who is taken to the card database first
  assert.equal((await (await browser.newContext({baseURL})).request.post('/api/signup',{headers,data:{name:'sample_admin',password:'synthetic test'}})).status(),200);
  assert.equal((await page.request.post('/api/signup',{headers,data:{name:'sample_owner',password:'synthetic test'}})).status(),200);
  const {id} = await (await page.request.post('/api/collections',{headers,data:{name:'Sample binder'}})).json();
  const cards = [
    ['bolt','Lightning Bolt','{R}',1,'Instant','Lightning Bolt deals 3 damage to any target.','R','m10','Magic 2010','146','common',4],
    ['strike','Lightning Strike','{1}{R}',2,'Instant','Lightning Strike deals 3 damage to any target.','R','m19','Core Set 2019','152','uncommon',3],
    ['counter','Counterspell','{U}{U}',2,'Instant','Counter target spell.','U','mh2','Modern Horizons 2','267','uncommon',2],
    ['elves','Llanowar Elves','{G}',1,'Creature - Elf Druid','{T}: Add {G}.','G','m19','Core Set 2019','314','common',4],
    ['wrath','Wrath of God','{2}{W}{W}',4,'Sorcery','Destroy all creatures.','W','2xm','Double Masters','39','rare',1],
    ['sage','Reclamation Sage','{2}{G}',3,'Creature - Elf Shaman','When this creature enters, you may destroy target artifact or enchantment.','G','m19','Core Set 2019','196','uncommon',2],
    ['bear','Runeclaw Bear','{1}{G}',2,'Creature - Bear','','G','m19','Core Set 2019','197','common',4],
  ];
  const insert = cardInsertStatement(db), own = db.prepare("INSERT INTO collection_cards(collection_id,card_id,foil,condition,language,proxy,quantity) VALUES(?,?,0,'NM','en',0,?)");
  for (const [key,name,cost,value,type,text,color,set,setName,number,rarity,count] of cards) {
    insert.run(key,'o-'+key,name,cost,value,type,text,color,color,'{}',set,setName,number,rarity,null,'2024-01-01',null);
    own.run(id,key,count);
  }
  const button = name => page.getByRole('button',{name,exact:true});
  const labels = page.getByRole('region',{name:'Labels',exact:true});
  const titles = () => labels.locator('.labelrow b').allInnerTexts();
  const pick = async (name,option) => {
    await page.locator('.proxybody').getByRole('button',{name:new RegExp('^'+name+'[:,]')}).click();
    await page.getByRole('option',{name:option,exact:true}).click();
  };
  const capture = async name => { if (process.env.KARTOTEK_SCREENSHOTS) await page.screenshot({path:resolve(process.env.KARTOTEK_SCREENSHOTS,name+'.png')}); };

  // from the Library, by class in call number order
  await page.goto('/app/library');
  await button('Print labels').click();
  await labels.locator('.labelrow').first().waitFor();
  const byClass = await titles();
  assert.ok(byClass.includes('530 Burn/Drain') && byClass.includes('340 Counterspells'), byClass.join());
  assert.deepEqual(byClass.filter(t=>/^\d/.test(t)),[...byClass.filter(t=>/^\d/.test(t))].sort());
  assert.equal(byClass.at(-1),'No class');
  await capture('by-class');

  // the PDF: a turned or upright Letter page with labels of 67 x 100 mm
  const pdf = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'),button('Export PDF').click()]);
    assert.equal(download.suggestedFilename(),'drawer-labels.pdf');
    const bytes = readFileSync(await download.path());
    if (process.env.KARTOTEK_SCREENSHOTS) await download.saveAs(resolve(process.env.KARTOTEK_SCREENSHOTS,`labels-${Date.now()}.pdf`));
    return PDFDocument.load(bytes);
  };
  await page.getByText('67 x 100 mm',{exact:true}).waitFor();
  let doc = await pdf();
  assert.equal(doc.getPageCount(),Math.ceil(byClass.length/6));
  await page.getByLabel('Print on both sides').check();
  assert.equal((await pdf()).getPageCount(),2*Math.ceil(byClass.length/6));
  await page.getByLabel('Print on both sides').uncheck();

  // sideways, for toploaders, by set and then color, with one label unticked
  await pick('Cards stand','Sideways');
  await page.getByText('93 x 74 mm',{exact:true}).waitFor();
  await pick('Made for','Toploaders (76 x 100 mm)');
  await page.getByText('100 x 83 mm',{exact:true}).waitFor();
  await pick('One label for each','Set');
  await pick('Then for each','Color');
  assert.deepEqual(await titles(),['M19 Core Set 2019','Red','Green','2XM Double Masters','White','M10 Magic 2010','Red','MH2 Modern Horizons 2','Blue']);
  await labels.locator('.labelrow').first().click();
  await page.getByText('8 of 9 chosen').waitFor();
  await page.getByLabel('Your own labels').fill('X1 | Trade box\nCommons to sort');
  await page.getByText('10 of 11 chosen').waitFor();
  await capture('by-set');
  await page.getByLabel('Above the cards').fill('12');
  await page.getByText('can stop the drawer from closing',{exact:false}).waitFor();
  await page.getByLabel('Above the cards').fill('7');
  // the choices are kept with the account
  await page.waitForTimeout(1200);
  await page.reload();
  await page.getByText('100 x 83 mm',{exact:true}).waitFor();

  // every card with its own call number
  await pick('One label for each','Every card (full call number)');
  assert.ok((await titles()).includes('530 LIG M10 146 Lightning Bolt'));

  // Forge: a new project with one divider for each label, shown and ready for Batch export
  await pick('One label for each','Class (call number)');
  await pick('Then for each','Nothing more');
  await page.getByLabel('Your own labels').fill('');
  const wanted = await titles();
  await button('3D print in Forge...').click();
  await page.getByRole('button',{name:'Dividers',exact:true}).click();
  await page.waitForURL('**/app/forge/new');
  await page.getByText(`Added ${wanted.length} dividers`).waitFor({timeout:30000});
  const frame = page.frames().find(item => item !== page.mainFrame());
  const made = await frame.evaluate(() => ({active:PROJECT.active,view:workViewKind(),names:designList('divider').map(t=>t.name),
    texts:designList('divider').map(t=>designDoc('divider',t).arr.rows[0].items[0].lines[0].text)}));
  assert.deepEqual(made,{active:'divider',view:'divider',names:wanted,texts:wanted});
  await page.waitForTimeout(1500);
  await capture('forge-dividers');
  // new Forge drawers leave the room above the cards that the paper labels count on
  assert.ok(await frame.evaluate(() => {
    const d = projectDesign('drawers').drawers, dims = drawerDimensions(d);
    return dims.openH - d.clearance - d.floor >= 110 - 0.01 && d.width >= 76.7 - 0.01;
  }));
  const [file] = await Promise.all([page.waitForEvent('download',{timeout:60000}),(async()=>{
    await page.locator('.forgemenus').getByRole('button',{name:/^Export/}).click();
    await page.locator('#dropdown .dd').getByText('Batch export...',{exact:true}).click();
    const dialog = frame.locator('#dlg');
    assert.equal(await dialog.locator('#f_build').inputValue(),'p:divider');
    assert.equal(await dialog.locator('#bxsets').isVisible(),false);
    await capture('forge-batch');
    await dialog.getByRole('button',{name:'Export',exact:true}).click();
  })()]);
  assert.match(file.suggestedFilename(),/\.3mf$/);
  assert.ok(readFileSync(await file.path()).length > 10000);

  // unsaved dividers are kept when the person cancels, and labels on their way do not land in them
  const tab = name => page.locator('#modetabs').getByRole('tab',{name,exact:true}).click();
  await tab('Proxies');
  await button('3D print in Forge...').click();
  await page.getByRole('button',{name:'Front labels',exact:true}).click();
  await page.locator('dialog#dlg[open]').getByRole('button',{name:'Cancel',exact:true}).click();
  await page.waitForTimeout(800);
  assert.equal(await frame.evaluate(() => designList('label').length),1);
  await tab('Proxies');
  await button('3D print in Forge...').click();
  await page.getByRole('button',{name:'Front labels',exact:true}).click();
  await page.locator('dialog#dlg[open]').getByRole('button',{name:'Discard changes',exact:true}).click();
  await page.getByText(`Added ${wanted.length} labels`).waitFor({timeout:30000});
  const second = page.frames().find(item => item !== page.mainFrame());
  assert.deepEqual(await second.evaluate(() => [designList('label').length,PROJECT.active,designById('label',projectDesign('drawers').drawers.labels[0].labelId)?.name]),[wanted.length,'label',wanted[0]]);
  await page.waitForTimeout(1500);
  await capture('forge-labels');

  await page.setViewportSize({width:390,height:844});
  await page.goto('/app/library');
  await button('Print labels').click();
  await labels.locator('.labelrow').first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await capture('phone');
  assert.deepEqual(errors,[]);
  console.log('Drawer labels from the Library, the PDF, and dividers and front labels in Forge passed.');
} finally {
  await browser.close();
  await app.close();
  db.close();
  rmSync(dir,{recursive:true,force:true});
}
