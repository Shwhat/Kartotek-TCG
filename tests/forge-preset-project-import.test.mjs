import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';
const expected = {"presets.js":"f61aa24c3b82667bcf637ee2f5b6612030fcdc5a","projects.js":"a140b977a0a7a867769cb202373bab80921d42b1","host.js":"d269d6a233e4a371f96963c1873fa5c39c9fedbc","rows.js":"fcf5b3ed9835ee6536a74da04877d83bd9b1ed4b","theme.js":"a168e6adbdbeffba6921e58f382b8d9b95a16329"};
const manifest = JSON.parse(readFileSync(new URL('../docs/forge-build-import.json',import.meta.url)));
const reviewedTarget = {"rows.js":"2a2115ed77c3e43b2889f7ce6b637b17cefe3505"};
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
