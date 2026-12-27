import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../apps/vault/forge/ui/js/drawer-stops.js', import.meta.url));
test('drawer-stop head radius preserves original geometry', () => {
  const context = vm.createContext({});
  new vm.Script(source.toString()).runInContext(context);
  assert.equal(vm.runInContext('drawerStopHeadRadius(4)', context), 3.5);
  assert.equal(vm.runInContext('drawerStopHeadRadius(8)', context), 5);
  assert.throws(() => vm.runInContext('validateDrawerStops({stopEnabled: 1})', context), /valid drawer-stop setting/);
  assert.doesNotThrow(() => vm.runInContext('validateDrawerStops({stopEnabled: false})', context));
});
