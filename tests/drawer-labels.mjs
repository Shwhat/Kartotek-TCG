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
  await page.waitForURL('**/app/forge/labels');
  await labels.locator('.labelrow').first().waitFor();
  const byClass = await titles();
  assert.ok(byClass.includes('530 Burn/Drain') && byClass.includes('340 Counterspells'), byClass.join());
  assert.deepEqual(byClass.filter(t=>/^\d/.test(t)),[...byClass.filter(t=>/^\d/.test(t))].sort());
  assert.equal(byClass.at(-1),'No class');
  await capture('by-class');

  // the PDF: a turned or upright Letter page with labels of 67 x 100 mm
  const pdf = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'),button('Export PDF').click()]);
    assert.equal(download.suggestedFilename(),'labels.pdf');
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

  // pictures: stand-ins are drawn here, because the real ones come from Scryfall
  const drawn = (width,height,text,color) => page.evaluate(([w,h,words,fill]) => {
    const canvas = Object.assign(document.createElement('canvas'),{width:w,height:h}), ctx = canvas.getContext('2d');
    ctx.fillStyle = fill; ctx.fillRect(0,0,w,h);
    ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(w/2,h*.4,w*.22,0,7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `${w/12}px sans-serif`; ctx.fillText(words,w*.06,h*.94);
    return canvas.toDataURL('image/png').split(',')[1];
  },[width,height,text,color]).then(data => Buffer.from(data,'base64'));
  const art = await drawn(626,457,'card art','#2b4c7e'), full = await drawn(745,1040,'whole card','#5a2d6d'), mine = await drawn(900,1200,'my picture','#23705a');
  db.exec("UPDATE cards SET image_url = 'https://cards.scryfall.io/normal/front/0/0/00000000-0000-0000-0000-00000000000' || (rowid % 10) || '.jpg'");
  const asked = [];
  let broken = false;
  await context.route(/\/api\/card-images\/|cards\.scryfall\.io|\/pictures\//, route => {
    const url = route.request().url();
    asked.push(url);
    return broken ? route.fulfill({status:502,json:{error:'none'}}) : route.fulfill({contentType:'image/png',body:url.includes('art_crop') ? art : full});
  });
  await page.waitForTimeout(1200);
  await page.reload();
  await labels.locator('.labelrow').first().waitFor();
  /** The color in the middle of a spot of a label in the preview, from 0 to 1 across and down. */
  const spot = (index,x,y) => page.locator('.labelpic canvas').nth(index).evaluate((canvas,[px,py]) =>
    [...canvas.getContext('2d').getImageData(Math.round(canvas.width*px),Math.round(canvas.height*py),1,1).data].slice(0,3).join(),[x,y]);
  const until = async (index,x,y,color) => {
    // a label is drawn once it can be seen
    await page.locator('.labelpic').nth(index).scrollIntoViewIfNeeded();
    for (let turn = 0; turn < 50; turn++) { if (await spot(index,x,y).catch(()=>'') === color) return; await page.waitForTimeout(100); }
    assert.equal(await spot(index,x,y),color);
  };
  const blue = '43,76,126', purple = '90,45,109', green = '35,112,90', white = '255,255,255';
  await until(0,.05,.95,white);
  await pick('Picture','The rarest card behind each label');
  await until(0,.05,.7,blue);
  await capture('art-part');
  await pick('Picture goes','Behind the text');
  await until(0,.01,.5,blue);
  await capture('art-full');
  await pick('Picture goes','Whole card or picture');
  await until(0,.05,.2,purple);
  await capture('art-whole');
  // the PDF asks for the full-size card
  await pdf();
  assert.ok(asked.some(url => url.includes('size=png')));
  await pick('Picture goes','Under or beside the text');

  // a picture of your own on one label, and none on another
  await page.getByRole('button',{name:/^Picture for /}).first().click();
  const dialog = page.locator('dialog#dlg[open]');
  await dialog.locator('.artpick').first().waitFor();
  await page.waitForTimeout(300);
  await capture('choose-picture');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'),dialog.getByRole('button',{name:'Upload a picture...',exact:true}).click()]);
  await chooser.setFiles({name:'My dragon.png',mimeType:'image/png',buffer:mine});
  await until(0,.05,.7,green);
  await page.getByRole('button',{name:/^Picture for /}).nth(1).click();
  await dialog.getByRole('button',{name:'No picture',exact:true}).click();
  await until(1,.05,.95,white);
  await until(2,.05,.7,blue);
  await capture('own-picture');
  // kept with the account, and offered again from the art library for every label
  await page.waitForTimeout(1200);
  await page.reload();
  await until(0,.05,.7,green);
  await page.getByRole('button',{name:'Clear pictures chosen for single labels',exact:true}).click();
  await until(0,.05,.7,blue);
  await pick('Picture','One picture on every label');
  await dialog.getByRole('button',{name:'Art library...',exact:true}).click();
  await dialog.getByTitle('My dragon',{exact:false}).click();
  await until(1,.05,.7,green);
  await page.getByText('My dragon',{exact:true}).waitFor();
  // any card can be found and used for one label
  await page.getByRole('button',{name:/^Picture for /}).first().click();
  await dialog.getByLabel('Find a card for its art').fill('wrath');
  await dialog.getByLabel('Find a card for its art').press('Enter');
  await dialog.getByTitle(/Wrath of God/).click();
  await until(0,.05,.7,blue);
  // a picture that cannot be had is named before anything is printed
  await pick('Picture','The rarest card behind each label');
  await page.waitForTimeout(1200);
  broken = true;
  await page.reload();
  await labels.locator('.labelrow').first().waitFor();
  await button('Export PDF').click();
  await page.getByText('Some pictures are missing').waitFor();
  const [without] = await Promise.all([page.waitForEvent('download'),dialog.getByRole('button',{name:'Export without them',exact:true}).click()]);
  assert.ok(readFileSync(await without.path()).length > 5000);
  broken = false;
  await pick('Picture','No picture');
  await page.getByRole('button',{name:'Clear pictures chosen for single labels',exact:true}).click();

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
  await pick('Picture','The rarest card behind each label');
  await until(0,.95,.6,blue);
  await capture('sideways-part');
  await pick('Picture goes','Whole card or picture');
  await page.waitForTimeout(500);
  await capture('sideways-whole');
  await pick('Picture','No picture');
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
  await page.locator('dialog#dlg[open]').getByRole('button',{name:'Open in Forge',exact:true}).click();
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

  // back to the labels: unsaved dividers are kept when the person cancels
  const back = async answer => {
    await page.getByRole('button',{name:/^Project: /}).click();
    await page.locator('#dropdown .dd').getByText('Paper labels...',{exact:true}).click();
    await page.locator('dialog#dlg[open]').getByRole('button',{name:answer,exact:true}).click();
  };
  await back('Cancel');
  await page.waitForTimeout(500);
  assert.match(page.url(),/forge\/new$/);
  await back('Discard changes');
  await page.waitForURL('**/app/forge/labels');
  await labels.locator('.labelrow').first().waitFor();
  await button('3D print in Forge...').click();
  await page.locator('dialog#dlg[open]').getByRole('button',{name:/^Make[:,]/}).click();
  await page.getByRole('option',{name:'Front labels',exact:true}).click();
  await page.locator('dialog#dlg[open]').getByRole('button',{name:'Open in Forge',exact:true}).click();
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
  console.log('Drawer labels from the Library, their pictures, the PDF, and dividers and front labels in Forge passed.');
} finally {
  await browser.close();
  await app.close();
  db.close();
  rmSync(dir,{recursive:true,force:true});
}
