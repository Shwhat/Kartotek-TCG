import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium} = createRequire(resolve('apps/forge/package.json'))('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.context().setOffline(true);
  const remote = [];
  page.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url());});
  page.on('pageerror',error=>console.error(error.message));
  await page.goto(pathToFileURL(resolve('apps/forge/build/forge-local.html')).href);
  const ready = ()=>page.waitForSelector('#save:enabled');
  await ready();
  const frame = ()=>page.frames()[1];
  assert.equal(await frame().evaluate(async()=> (await loadFont('comic-neue','400')).unitsPerEm>0),true);
  assert.equal(await frame().evaluate(()=>LIB.fonts.length),33);
  assert.equal(await frame().evaluate(()=>Object.keys(embeddedFonts).length),89);
  await frame().evaluate(()=>{L.size.w=84; render();});
  await page.getByLabel('Project name').fill('Offline sample');
  await page.locator('#save').click();
  await page.getByText('Saved in this browser',{exact:true}).waitFor();
  await page.reload();
  await ready();
  await page.locator('select').selectOption({label:'Offline sample'});
  await ready();
  // Save is enabled before the reopened project finishes loading; wait for it.
  await frame().waitForFunction(()=>L.size.w===84,null,{timeout:12000});
  assert.equal(await frame().evaluate(()=>L.size.w),84);
  assert.ok(await frame().evaluate(async()=>{
    const output = await standard3MF(partMeshes(await buildLabel(clone(L))),{bed:'h2d',name:'local'});
    return output.size || output.length;
  }));
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),['kartotek.forge.local.v1']);
  assert.deepEqual(remote,[]);
  console.log('Offline file startup, embedded font, save, reload, open and 3MF passed');
} finally {await browser.close();}
