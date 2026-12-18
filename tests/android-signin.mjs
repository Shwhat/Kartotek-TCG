import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {buildApp} from './apps/server/src/app.js';

assert.equal(process.env.NODE_ENV, 'test');
const db = new DatabaseSync(':memory:');
const invite = 'SYNTHETIC_ANDROID_SETUP_ONLY_123456789';
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations:1000, bootstrapToken:invite, pictureDownloads:false, mtgjsonSchedule:false
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.__manaVaultApp = {
      getSettings:async()=>({}), appInfo:async()=>({device:'Test phone'}),
      setSettings:async settings=>{
        if (settings.token && settings.server === 'https://example.invalid') localStorage.setItem('registered','1');
      }
    };
  });
  // Serve built assets like Capacitor and forward only the test API to Fastify.
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === 'https://localhost') {
      const file = url.pathname === '/' ? '/index.html' : url.pathname;
      return route.fulfill({path:resolve('apps/web/dist'+file)});
    }
    assert.equal(url.origin, 'https://example.invalid');
    assert(url.pathname.startsWith('/api/'));
    const result = await app.inject({method:request.method(),url:url.pathname,
      headers:{origin:'https://localhost',...request.headers()},payload:request.postData() ?? undefined});
    await route.fulfill({status:result.statusCode,body:result.body,headers:result.headers});
  });
  await page.goto('https://localhost/');
  await page.locator('#server').fill('http://example.invalid');
  await page.getByText('Continue',{exact:true}).click();
  await page.getByRole('alert').filter({hasText:'https only'}).waitFor();
  await page.locator('#server').fill('https://example.invalid');
  await page.getByText('Continue',{exact:true}).click();
  await page.getByText('Create account',{exact:true}).click();
  await page.locator('#pw').fill('synthetic password');
  await page.locator('#invite').fill('old invite');
  await page.getByText('Change server',{exact:true}).click();
  await page.getByText('Continue',{exact:true}).click();
  assert.equal(await page.locator('#pw').inputValue(),'');
  await page.getByText('Create account',{exact:true}).click();
  assert.equal(await page.locator('#invite').inputValue(),'');
  await page.locator('#name').fill('android_user');
  await page.locator('#pw').fill('synthetic password');
  await page.locator('#pw2').fill('synthetic password');
  await page.locator('#invite').fill(invite);
  await page.locator('button[type=submit]').click();
  await page.waitForFunction(()=>localStorage.getItem('registered')==='1');
  assert.equal(db.prepare('SELECT count(*) AS n FROM devices').get().n,1);
  assert.deepEqual(errors,[]);
  console.log('Android sign-in, HTTPS, server reset, first invite and device registration passed');
} finally {await browser.close();await app.close();db.close();}
