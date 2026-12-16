import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../apps/forge/ui/js/drawer-stops.js', import.meta.url));
test('source matches reviewed Git blob', () => {
  const sha = createHash('sha1').update('blob ' + source.length + '\0').update(source).digest('hex');
  assert.equal(sha, '71529c2f0bd678b9742868065a1944a5186cf7e1');
});
test('drawer-stop head radius preserves original geometry', () => {
  const context = vm.createContext({});
  new vm.Script(source.toString()).runInContext(context);
  assert.equal(vm.runInContext('drawerStopHeadRadius(4)', context), 3.5);
  assert.equal(vm.runInContext('drawerStopHeadRadius(8)', context), 5);
  assert.throws(() => vm.runInContext('validateDrawerStops({stopEnabled: 1})', context), /valid drawer-stop setting/);
  assert.doesNotThrow(() => vm.runInContext('validateDrawerStops({stopEnabled: false})', context));
});
