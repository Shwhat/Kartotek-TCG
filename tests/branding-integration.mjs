import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

assert.equal(process.env.NODE_ENV, 'test');
const db = new DatabaseSync(':memory:');
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true,
  pictureDownloads: false, mtgjsonSchedule: false
});
const browser = await chromium.launch();
try {
  const baseURL = await app.listen({host:'127.0.0.1', port:0});
  const page = await browser.newPage({baseURL});
  page.setDefaultTimeout(8000);
  const capture = async name => {
    if (process.env.KARTOTEK_EVIDENCE)
      await page.screenshot({path:resolve(process.env.KARTOTEK_EVIDENCE,name+'.png'),fullPage:true});
  };
  const failures = [];
  page.on('pageerror', e => failures.push(e.message));
  page.on('request', r => {
    if (r.resourceType() === 'font' && !r.url().startsWith(baseURL+'/')) failures.push(r.url());
  });
  const contrast = async (selector,min = 4.5) => {
    const ratio = await page.locator(selector).first().evaluate(el => {
      const lum = rgb => rgb.match(/\d+/g).slice(0,3).reduce((v,c,i)=>{
        const s = c/255;
        return v + [0.2126,0.7152,0.0722][i]*(s<=0.04045?s/12.92:((s+0.055)/1.055)**2.4);
      },0);
      const fg = lum(getComputedStyle(el).color);
      while (getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)') el = el.parentElement;
      const bg = lum(getComputedStyle(el).backgroundColor);
      return (Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05);
    });
    console.log(selector,ratio.toFixed(2));
    assert(ratio>=min, selector);
  };
  for (const [width,colorScheme] of [[1440,'light'],[390,'dark'],[320,'light']]) {
    await page.setViewportSize({width,height:840});
    await page.emulateMedia({colorScheme});
    await page.goto('/login');
    await page.waitForFunction(()=>document.querySelector('.brand img')?.naturalWidth);
    assert.match(await page.title(),/Kartotek TCG/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.equal(await page.evaluate(()=>document.fonts.check('25px "Libre Caslon Display"')),true);
    await capture('login-'+width);
    for(const selector of ['.brand h1','.brand p','#go','label','#name','.tabs .on']) await contrast(selector);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'pw');
    await page.click('[data-t=up]');
    await page.fill('#name','sample');
    await page.fill('#pw','synthetic test');
    await page.fill('#pw2','mismatch');
    await page.click('#go');
    await page.locator('#msg').getByText(/match/).waitFor();
    await contrast('#msg');
  }
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  assert.equal(manifest.name,'Kartotek TCG');
  for (const {src} of manifest.icons) {
    const response = await page.request.get(src);
    assert.equal(response.headers()['content-type'],'image/png');
  }
  await page.route('**/*.woff2', r=>r.abort());
  await page.reload();
  await page.locator('#name').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  await page.unroute('**/*.woff2');
  assert.equal((await page.request.post('/api/signup',{headers:{'x-mana-vault':'1'},
    data:{name:'sample_owner',password:'synthetic test'}})).status(),200);
  await page.goto('/about/overview');
  await page.getByText('Interface font licenses').waitFor();
  await capture('setup');
  await page.context().clearCookies();
  assert.equal((await page.request.post('/api/signup',{headers:{'x-mana-vault':'1'},
    data:{name:'sample_reader',password:'synthetic test'}})).status(),200);
  const notes = () => page.request.get('/api/notes').then(r => r.text());
  assert.match(await notes(),/About Kartotek TCG/);
  const row = db.prepare("SELECT id FROM note_pages WHERE builtin='about' ORDER BY owner_id DESC LIMIT 1").get();
  const update = db.prepare('UPDATE note_pages SET title=?, body=? WHERE id=?');
  for (const old of ['About Mana Vault','About ManaWorks Vault']) {
    update.run(old, '[Open the '+old+' guide](/about)\n', row.id);
    assert.match(await notes(),/About Kartotek TCG/);
    const body = await (await page.request.get('/api/notes/pages/'+row.id)).text();
    assert.match(body,/Open the About Kartotek TCG guide/);
    assert.equal(db.prepare('SELECT title FROM note_pages WHERE id=?').get(row.id).title,old);
  }
  update.run('My reference','My custom guide',row.id);
  assert.match(await notes(),/My reference/);
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:860});
    await page.goto('/about/overview');
    await page.getByText('Interface font licenses').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await contrast('.abpage h1');
    await page.locator('.abpage h1').filter({hasText:'Overview'}).waitFor();
    await capture('about-'+width);
    assert.equal(await page.locator('a[href*="OFL-"]').count(),3);
    for (const a of await page.locator('a[href*="OFL-"]').all()) {
      const notice = await page.request.get(await a.getAttribute('href'));
      assert.match(await notice.text(),/SIL OPEN FONT LICENSE/i);
    }
  }
  await page.setViewportSize({width:1280,height:860});
  await page.goto('/app/forge/new');
  const theme = label => page.locator('#dropdown .dd').filter({has:page.getByText(label,{exact:true})});
  const openView = () => page.locator('#titlebar .mbtn').getByText('View',{exact:true}).click();
  const frame = page.frameLocator('iframe[title="Forge project editor"]');
  await frame.locator('#props details').first().waitFor();
  for (const [mode,label] of [['dark','Dark'],['light','Light'],['system','System'],['plain-system','Kartotek colors'],['plain-dark','Dark'],['plain-light','Light'],['light','Kartotek colors'],['system','System']]) {
    await openView();
    await theme(label).click();
    const plain = mode.startsWith('plain-'), system = mode.endsWith('system');
    await page.emulateMedia({colorScheme:system ? 'dark' : 'light'});
    const effective = system ? 'dark' : mode.replace('plain-','');
    const shown = 'html[data-theme='+effective+']'+(plain ? '[data-style=plain]' : ':not([data-style])');
    await page.locator(shown).waitFor();
    await frame.locator(shown).waitFor();
    assert.equal(await page.locator('#titlebar .apptitle').innerText(),'Kartotek TCG');
    assert.equal(await frame.locator('#app-brand').isVisible(),false);
    await contrast('nav[aria-label="Forge"] button');
    await capture('forge-'+mode);
  }
  await page.emulateMedia({colorScheme:'light'});
  await frame.locator('html[data-theme=light]').waitFor();
  await page.reload();
  await frame.locator('#props details').first().waitFor();
  await openView();
  for (const [label,on] of [['Light',false],['Dark',false],['System',true],['Kartotek colors',true]])
    assert.equal((await theme(label).locator('.ck').innerText()).trim() !== '',on,label);
  assert.deepEqual(failures,[]);
  console.log('Kartotek branding checks passed',browser.version());
} finally {
  await browser.close();
  await app.close();
}
