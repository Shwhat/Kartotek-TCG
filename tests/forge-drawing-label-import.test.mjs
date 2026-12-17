import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';
const expected = {"drawings.js":"5f6a754b28e44630f1781d3eb10013789112ee62","labels.js":"677418c6fc382811eea355278deac8703557b6a0","layout.js":"311e24c6c9f39731e6fd694252b58379c9783088"};
for (const [name, sha] of Object.entries(expected)) {
  test(name+' exact source and syntax', () => {
    const bytes=readFileSync(new URL('../apps/forge/ui/js/'+name,import.meta.url));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha);
    new vm.Script(bytes.toString(),{filename:name});
  });
}
