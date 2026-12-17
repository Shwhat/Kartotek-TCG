import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';
const expected = {
  "mesh.js": "2da238b5d8ea76f1931d37e5ffc6a05653e33d13",
  "geom.js": "05287a304642f33213a1af6595c95d6350db5a7d",
  "drawers.js": "96f612fd911ea3a91951817dcc29fa9335825ab6",
  "export.js": "2b054076a0a99e072ea6b30e2c91921dde5da95e"
};
function source(name) { return readFileSync(new URL('../apps/forge/ui/js/'+name, import.meta.url)); }
for (const [name, sha] of Object.entries(expected)) {
  test(name+' exact source and syntax', () => {
    const bytes = source(name);
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'), sha);
    new vm.Script(bytes.toString(), {filename:name});
  });
}
test('geometry bounds retain millimeter conversion', () => {
  const context = vm.createContext({ClipperLib:{}});
  new vm.Script(source('geom.js').toString()).runInContext(context);
  const b = vm.runInContext('gBounds([[{X:-1000,Y:2000},{X:3000,Y:5000}]])',context);
  assert.deepEqual(JSON.parse(JSON.stringify(b)), {x0:-1,y0:2,x1:3,y1:5,w:4,h:3});
});
test('export CRC32 standard vector', () => {
  const context = vm.createContext({TextEncoder, Blob, Response});
  new vm.Script(source('export.js').toString()).runInContext(context);
  assert.equal(vm.runInContext("crc32(enc('123456789'))",context),0xcbf43926);
});
