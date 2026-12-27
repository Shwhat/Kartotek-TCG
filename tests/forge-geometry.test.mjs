import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
function source(name) { return readFileSync(new URL('../apps/vault/forge/ui/js/'+name, import.meta.url)); }
for (const name of ['mesh.js', 'geom.js', 'drawers.js', 'export.js', 'drawings.js',
  'labels.js', 'layout.js', 'presets.js', 'projects.js', 'host.js', 'rows.js', 'theme.js']) {
  test(name+' has valid JavaScript syntax', () => {
    new vm.Script(source(name).toString(), {filename:name});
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
