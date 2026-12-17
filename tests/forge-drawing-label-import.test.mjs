import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';
const expected = {"drawings.js":"5f6a754b28e44630f1781d3eb10013789112ee62","labels.js":"677418c6fc382811eea355278deac8703557b6a0","layout.js":"311e24c6c9f39731e6fd694252b58379c9783088"};
const manifest = JSON.parse(readFileSync(new URL('../docs/forge-build-import.json',import.meta.url)));
const reviewedTarget = {"labels.js":"f579dda3b87383c274e477b6398bc92eb42038e9"};
for (const [name, sha] of Object.entries(expected)) {
  test(name+' reviewed source identity and syntax', () => {
    const bytes=readFileSync(new URL('../apps/forge/ui/js/'+name,import.meta.url));
    const provenance = manifest.files.find(x=>x.path==='ui/js/'+name);
    assert.equal(provenance.sha,sha);
    assert.equal(provenance.target_sha || provenance.sha, reviewedTarget[name] || sha);
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),reviewedTarget[name] || sha);
    new vm.Script(bytes.toString(),{filename:name});
  });
}
