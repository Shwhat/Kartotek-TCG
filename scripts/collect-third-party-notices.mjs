// Collect notices from exact installed npm packages. Unknown/missing evidence is reported, never silently cleared.
// Usage: node scripts/collect-third-party-notices.mjs web|forge|runtime
import {readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, copyFileSync, statSync} from 'node:fs';
import {resolve, join, basename} from 'node:path';
import {createHash} from 'node:crypto';
const mode = process.argv[2];
if (!['web','forge','runtime'].includes(mode)) throw Error('Expected web, forge or runtime');
const root = resolve(mode === 'forge' ? 'apps/vault/forge' : 'apps/vault');
const target = resolve(mode === 'runtime' ? 'build/runtime-notices' : 'apps/vault/apps/web/dist/third-party', mode);
mkdirSync(target,{recursive:true});
const json = p=>JSON.parse(readFileSync(p,'utf8'));
const blob = data=>createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
const lock = json(join(root,'package-lock.json')).packages;
const known = new Set(['MIT','Apache-2.0','OFL-1.1','BlueOak-1.0.0','BSD-3-Clause','BSD-2-Clause','ISC','Unlicense','0BSD','(MIT AND Zlib)']);
const issues=[], packages=[], selected = new Set();
const isPackage = (p,v)=>p.startsWith('node_modules/') && !v.link;
const installed = p=>existsSync(join(root,p,'package.json'));
function selectInput(input) {
  const normalized=input.replaceAll('\\','/').replace(/^\.\//,'');
  if (!normalized.includes('node_modules/')) return;
  const matches= [...normalized.matchAll(/(?:^|\/)node_modules\/(?:@[^/]+\/)?[^/]+/g)];
  const last=matches.at(-1);
  const path=last ? normalized.slice(0,last.index+last[0].length) : '';
  if (isPackage(path,lock[path]??{} ) && lock[path] && installed(path)) selected.add(path);
  else issues.push('Unmapped bundle input: '+input);
}
if (mode === 'forge') {
  const evidence=json(join(root,'build/manifold-attribution.json'));
  for (const input of evidence.inputs) selectInput(input);
  const expected=readFileSync('docs/forge-dependency-integrity.tsv','utf8').split(/\r?\n/).find(l=>l.startsWith('ui/vendor/manifold.js\t'))?.split('\t')[1];
  if (!expected || expected !== evidence.bundleGitBlob) issues.push('Manifold bundle differs from reviewed dependency inventory');
  if (!selected.has('node_modules/manifold-3d')) issues.push('Manifold package not identified in bundle');
  writeFileSync(join(target,'manifold-attribution.json'),JSON.stringify(evidence,null,2)+'\n');
  for (const file of readdirSync('docs/forge-license-review').filter(n=>n.endsWith('.txt'))) copyFileSync(join('docs/forge-license-review',file),join(target,file));
  // Preserve exact upstream notices and the reviewed vendor texts in the distributed report.
  for (const file of readdirSync(join(root,'ui/vendor')).filter(n=>n.includes('LICENSE'))) copyFileSync(join(root,'ui/vendor',file),join(target,'vendor-'+file));
  for (const font of readdirSync(join(root,'assets/fonts'),{withFileTypes:true}).filter(f=>f.isDirectory())) {
    const file=join(root,'assets/fonts',font.name,'LICENSE');
    if (existsSync(file)) copyFileSync(file,join(target,'font-'+font.name+'.LICENSE'));
  }
} else {
  for (const [path,v] of Object.entries(lock)) if (isPackage(path,v) && installed(path) && (mode==='runtime'||!v.dev)) selected.add(path);
  if (mode === 'web') {
    for (const input of json(resolve('apps/vault/apps/web/dist/license-inputs.json'))) selectInput(input);
    // Separately copied offline OCR language model is classified as a dev dependency in the lock.
    if (installed('node_modules/@tesseract.js-data/eng')) selected.add('node_modules/@tesseract.js-data/eng');
    else issues.push('Offline OCR model package missing');
  }
}
for (const path of [...selected].sort()) {
  const entry=lock[path], directory=join(root,path);
  const actual=json(join(directory,'package.json'));
  const id=createHash('sha256').update(path).digest('hex').slice(0,16);
  const out=join(target,'npm',id); mkdirSync(out,{recursive:true});
  const files=[];
  for (const name of readdirSync(directory)) {
    if (!/^(licen[cs]e|notice|copying|copyright|unlicense)([._ -]|$)/i.test(name)) continue;
    const source=join(directory,name);
    if (!statSync(source).isFile()) continue;
    const data=readFileSync(source);
    if (!data.length) continue;
    copyFileSync(source,join(out,basename(name)));
    files.push({path:'npm/'+id+'/'+name,sha256:createHash('sha256').update(data).digest('hex')});
  }
  function addEvidence(name, data) {
    writeFileSync(join(out,name),data);
    files.push({path:'npm/'+id+'/'+name,sha256:createHash('sha256').update(data).digest('hex')});
  }
  if (path==='node_modules/abstract-logging' && entry.version==='2.0.1') {
    const readme=readFileSync(join(directory,'Readme.md'),'utf8');
    if (readme.includes('http://jsumners.mit-license.org/')) addEvidence('abstract-logging-MIT.txt',readFileSync('docs/distribution-notices/abstract-logging-MIT.txt'));
    else issues.push('abstract-logging license link changed');
  }
  if (path==='node_modules/tr46' && entry.version==='0.0.3') {
    const mapping=readFileSync(join(directory,'lib/mappingTable.json'));
    if (createHash('sha256').update(mapping).digest('hex')==='b6b39724dca9011113a08d9d6910204062b58169e98952acdfbd19bf2c31bbff') {
      for (const name of ['tr46-MIT.txt','Unicode-DFS-2015.txt']) addEvidence(name,readFileSync('docs/distribution-notices/'+name));
      const provenance='tr46 0.0.3 mappingTable.json is a modified/JSON-converted copy of Unicode IdnaMappingTable-8.0.0.txt, Copyright (c) 1991-2015 Unicode, Inc. The original generator removes comments, converts ranges to integer pairs and mappings to arrays; locally reproduced output matched byte-for-byte. https://www.unicode.org/Public/idna/8.0.0/IdnaMappingTable.txt\n';
      addEvidence('Unicode-modification-notice.txt',Buffer.from(provenance));
      if (mode==='runtime') {
        // Keep the Unicode terms and transformation statement alongside the actual packaged software.
        copyFileSync('docs/distribution-notices/Unicode-DFS-2015.txt',join(directory,'LICENSE-UNICODE'));
        copyFileSync('docs/distribution-notices/tr46-MIT.txt',join(directory,'LICENSE-MIT'));
        writeFileSync(join(directory,'NOTICE-UNICODE'),provenance);
        const index=join(directory,'index.js');
        const marker='/*! '+provenance.trim()+' */\n';
        const source=readFileSync(index,'utf8');
        if (!source.startsWith(marker)) writeFileSync(index,marker+source);
      }
    } else issues.push('tr46 Unicode mapping changed since its attribution review');
  }
  if (path==='node_modules/@tesseract.js-data/eng' && mode==='web' && entry.version==='1.0.0') {
    const model=readFileSync(join(directory,'4.0.0_best_int/eng.traineddata.gz'));
    const license=readFileSync('docs/distribution-notices/tessdata-best-LICENSE.txt');
    if (blob(model)==='730a6a59010b9440e38dd85f9fe6b6bf0637e6eb' && blob(license)==='d9a10c0d8e868ebf8da0b3dc95bb0be634c34bfe') {
      addEvidence('tessdata-best-LICENSE.txt',license);
      addEvidence('model-provenance.txt',Buffer.from('Apache-2.0 data, integerized from tessdata_best; npm wrapper declares MIT. Exact model blob: 730a6a59010b9440e38dd85f9fe6b6bf0637e6eb. Source: https://github.com/naptha/tessdata/tree/b86746569320a6103cea84cc2b8d9ee74f0f45d3/4.0.0_best_int; upstream model license: https://github.com/tesseract-ocr/tessdata_best/blob/e9f15884bc503cf905c8a1dbbc9cb14458152628/LICENSE\n'));
    } else issues.push('OCR model or upstream license differs from reviewed blobs');
  }
  if (/^node_modules\/@napi-rs\/canvas-(linux|darwin|win32|android)/.test(path)) {
    const license=readFileSync('docs/distribution-notices/canvas-LICENSE.txt');
    if (entry.version==='1.2.0' && blob(license)==='cad741fe3657a8688a2b701ffd3e194081ae4da2') addEvidence('canvas-upstream-LICENSE.txt',license);
    const nativeManifest=json('docs/distribution-notices/canvas-native-review.json');
    const bundle=readFileSync('docs/distribution-notices/canvas-native-NOTICES.txt');
    const variant=nativeManifest.variants[actual.name];
    const digest=data=>createHash('sha256').update(data).digest('hex');
    const sbomPath=join(directory,'sbom.cdx.json');
    if (existsSync(sbomPath)) addEvidence('sbom.cdx.json',readFileSync(sbomPath));
    if (!variant || entry.version!==nativeManifest.version || entry.integrity!==variant.packageIntegrity ||
        !existsSync(sbomPath) || digest(readFileSync(sbomPath))!==variant.sbomSHA256 ||
        !existsSync(join(directory,variant.binaryName)) || digest(readFileSync(join(directory,variant.binaryName)))!==variant.binarySHA256 ||
        digest(bundle)!==nativeManifest.noticeBundleSHA256 || nativeManifest.components.length!==nativeManifest.componentCount) {
      issues.push('Native Canvas evidence changed or unknown: '+path+'@'+entry.version);
    } else {
      addEvidence('canvas-native-NOTICES.txt',bundle);
      addEvidence('canvas-native-review.json',readFileSync('docs/distribution-notices/canvas-native-review.json'));
      if (mode==='runtime') for (const archive of nativeManifest.mplSourceArchives) {
        const source=join('build/canvas-sources',archive.filename);
        if (!existsSync(source) || digest(readFileSync(source))!==archive.sha256) {
          issues.push('Missing exact Canvas MPL source archive (distribution build required): '+archive.filename);
        } else addEvidence(archive.filename,readFileSync(source));
      }
    }
  }
  if (actual.name==='tesseract.js-core' || actual.name==='pdfjs-dist') {
    const review=json('docs/distribution-notices/ocr-pdf-review.json');
    const digest=data=>createHash('sha256').update(data).digest('hex');
    const same=(file,expected)=>existsSync(join(directory,file)) && digest(readFileSync(join(directory,file)))===expected;
    if (actual.name==='tesseract.js-core') {
      const bundle=readFileSync('docs/distribution-notices/ocr-native-NOTICES.txt');
      if (entry.version!==review.ocrVersion || digest(bundle)!==review.noticeSHA256 ||
          !Object.entries(review.ocrFiles).every(([file,sha])=>same(file,sha))) {
        issues.push('OCR native payload or attribution changed: '+path);
      } else {
        addEvidence('ocr-native-NOTICES.txt',bundle);
        addEvidence('ocr-pdf-review.json',readFileSync('docs/distribution-notices/ocr-pdf-review.json'));
      }
    } else {
      if (entry.version!==review.pdfVersion ||
          !Object.entries(review.liberationFontFiles).every(([file,sha])=>same(file,sha)) ||
          !Object.entries(review.pdfNotices).every(([file,sha])=>same(file,sha))) {
        issues.push('PDF nested license or Liberation font changed: '+path);
      } else {
        for (const file of Object.keys(review.pdfNotices)) addEvidence(file.replaceAll('/','-'),readFileSync(join(directory,file)));
        addEvidence('pdf-font-provenance.txt',Buffer.from('PDF.js 6.5.438 external/standard_fonts/README.md: Foxit PFBs extracted from PDFium, original code copyright 2014 Foxit Software Inc.; Liberation Sans 1.07.4 files are unmodified upstream GPLv2 with font exception. Docker distribution includes exact upstream 1.07.4 SFD source archive at /usr/share/kartotek/corresponding-source/debian/fonts-liberation/1_1.07.4-11/. https://github.com/mozilla/pdf.js/blob/v6.5.438/external/standard_fonts/README.md\n'));
        addEvidence('ocr-pdf-review.json',readFileSync('docs/distribution-notices/ocr-pdf-review.json'));
      }
    }
  }
  if (actual.version !== entry.version || (typeof actual.license === 'string' && actual.license !== entry.license)) issues.push('Installed metadata mismatch: '+path);
  if (!known.has(entry.license)) issues.push('License needs specific distribution review: '+path+' ('+entry.license+')');
  if (!files.length) issues.push('No package license/notice text located: '+path);
  packages.push({path, name:actual.name, version:actual.version, license:entry.license, resolved:entry.resolved, integrity:entry.integrity, files});
}
if (!packages.length) issues.push('No packages identified for '+mode);
const report={mode,packages,issues};
writeFileSync(join(target,'report.json'),JSON.stringify(report,null,2)+'\n');
console.log(mode+' notice inventory: '+packages.length+' packages, '+issues.length+' unresolved findings');
for (const issue of issues) console.log(issue);
