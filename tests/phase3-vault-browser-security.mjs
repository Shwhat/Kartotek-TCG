// Phase 3 runtime regression: real Chromium service worker with synthetic static responses only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';

const publicDir = 'apps/web/public';
const worker = fs.readFileSync(publicDir + '/sw.js');
const login = fs.readFileSync(publicDir + '/login.html');
const cacheName = 'mana-vault-shell-v4';
const staticPaths = ['/manifest.webmanifest','/brand.css','/icon.svg','/icon-192.png','/icon-512.png'];
let requests = [];
let networkVersion = 'install';
const server = http.createServer((req,res) => {
  const url = new URL(req.url,'http://localhost');
  requests.push({method:req.method,path:req.url});
  if (url.pathname === '/sw.js') {res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});res.end(worker);return;}
  if (req.method === 'POST') {
    let body=''; req.on('data',d=>body+=d); req.on('end',()=>{
      if(url.pathname === '/login') {assert.equal(new URLSearchParams(body).get('password'),'synthetic-password');res.writeHead(405);res.end('JavaScript required');}
      else {res.writeHead(200,{'Content-Type':'application/json'});res.end('{}');}
    });return;
  }
  if (url.pathname === '/login') {res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end(login);return;}
  if (url.pathname === '/api/config') {res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({signup:false,firstUser:false}));return;}
  if (staticPaths.includes(url.pathname)) {res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(networkVersion+':'+req.url);return;}
  if (url.pathname === '/') {res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end('<!doctype html><title>synthetic test page</title>');return;}
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end('network:'+req.url);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch();
try {
  const ctx=await browser.newContext({serviceWorkers:'allow'});
  const page=await ctx.newPage();
  await page.goto(origin);
  await page.evaluate(async ()=>{
    const old=await caches.open('mana-vault-shell-v3');
    await old.put('/brand.css',new Response('obsolete'));
    const foreign=await caches.open('forge-shell-ci');
    await foreign.put('/brand.css',new Response('foreign cache'));
    await foreign.put('/api/private',new Response('foreign private data'));
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const keys=await page.evaluate(()=>caches.keys());
  assert(keys.includes(cacheName)); assert(keys.includes('forge-shell-ci')); assert(!keys.includes('mana-vault-shell-v3'));
  const ownKeys=await page.evaluate(async name=>(await (await caches.open(name)).keys()).map(r=>new URL(r.url).pathname).sort(),cacheName);
  assert.deepEqual(ownKeys,[...staticPaths].sort());
  networkVersion='after-install';
  const before=requests.length;
  const result=await page.evaluate(async ()=>{
    const get=async p=>await (await fetch(p)).text();
    return {static:await get('/brand.css'),query:await get('/brand.css?probe=1'),api:await get('/api/private'),post:await (await fetch('/brand.css',{method:'POST',body:'test'})).text()};
  });
  assert.equal(result.static,'install:/brand.css');
  assert.equal(result.query,'after-install:/brand.css?probe=1');
  assert.equal(result.api,'network:/api/private');
  assert.equal(result.post,'{}');
  assert(!requests.slice(before).some(r=>r.method==='GET'&&r.path==='/brand.css'));
  assert(requests.slice(before).some(r=>r.path==='/brand.css?probe=1'));
  assert(requests.slice(before).some(r=>r.path==='/api/private'));
  assert(requests.slice(before).some(r=>r.method==='POST'&&r.path==='/brand.css'));
  assert.equal(await page.evaluate(async()=>await (await (await caches.open('forge-shell-ci')).match('/brand.css')).text()),'foreign cache');
  await page.goto(origin+'/login');
  assert(requests.some(r=>r.method==='GET'&&r.path==='/login'));
  const noJs=await browser.newContext({javaScriptEnabled:false});
  const fallback=await noJs.newPage();
  await fallback.goto(origin+'/login');
  await fallback.fill('#name','synthetic-user');
  await fallback.fill('#pw','synthetic-password');
  await Promise.all([fallback.waitForNavigation(),fallback.click('#go')]);
  assert.equal(new URL(fallback.url()).search,'');
  assert.equal(new URL(fallback.url()).pathname,'/login');
  assert(requests.some(r=>r.method==='POST'&&r.path==='/login'));
  assert(!requests.some(r=>r.path.includes('synthetic-password')||r.path.includes('synthetic-user')));
  await noJs.close();
  console.log('Vault service worker isolation and no-JavaScript login fallback passed');
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
