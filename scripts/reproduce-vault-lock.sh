#!/usr/bin/env bash
set -euo pipefail
# Run only in disposable candidate workspace. npm path and temp directory supplied by CI.
export KARTOTEK_CAP_CLI=8.7.1
cp package-lock.json "$RUNNER_TEMP/source-package-lock.json"
node --input-type=module <<'JS'
import fs from 'node:fs';
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const groups = ['dependencies', 'devDependencies', 'optionalDependencies'];
const manifests = Object.keys(lock.packages).filter(p => !p.includes('node_modules') && fs.existsSync(p ? p + '/package.json' : 'package.json'));
const desired = {'cross-spawn':'7.1.1',glob:'14.0.6',minimatch:'11.0.10',tar:'8.0.2',vite:'8.3.7'};
for (const path of manifests) {
  const file = path ? path + '/package.json' : 'package.json';
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const group of groups) {
    for (const name of Object.keys(pkg[group] || {})) {
      const entry = lock.packages[(path ? path + '/' : '') + 'node_modules/' + name] || lock.packages['node_modules/' + name];
      if (!entry) throw new Error('Missing original direct lock entry: ' + file + ' ' + name);
      if (entry.link) continue;
      if (!entry.version || !/^\d+\.\d+\.\d+(?:[-+].*)?$/.test(entry.version)) throw new Error('Unsupported original version: ' + name);
      pkg[group][name] = name === '@capacitor/cli' ? process.env.KARTOTEK_CAP_CLI : (desired[name] || entry.version);
    }
  }
  if (!path) pkg.overrides = {...pkg.overrides, 'cross-spawn':'7.1.1',glob:'14.0.6',minimatch:'11.0.10',tar:'8.0.2',vite:'8.3.7',rimraf:'6.1.4'};
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
}
// Explicitly resolve the target packages as temporary root dev dependencies.
// Keep the unrelated lock entries, and remove temporary direct pins after resolution.
const root = JSON.parse(fs.readFileSync('package.json','utf8'));
const temporary = {...desired, '@capacitor/cli': process.env.KARTOTEK_CAP_CLI, rimraf:'6.1.4'};
fs.writeFileSync(process.env.RUNNER_TEMP+'/candidate-root.json', JSON.stringify(root,null,2)+'\n');
for (const [name, version] of Object.entries(temporary)) {
  if (!['dependencies','devDependencies','optionalDependencies'].some(group => root[group]?.[name])) {
    root.devDependencies = {...root.devDependencies, [name]:version};
  }
}
fs.writeFileSync('package.json', JSON.stringify(root,null,2)+'\n');
for (const key of Object.keys(lock.packages)) {
  const marker = key.lastIndexOf('node_modules/');
  if (marker >= 0 && Object.hasOwn(temporary,key.slice(marker+'node_modules/'.length))) delete lock.packages[key];
}
fs.writeFileSync('package-lock.json',JSON.stringify(lock,null,2)+'\n');
JS
node "$KARTOTEK_NPM" install --package-lock-only --ignore-scripts --no-audit --no-fund
cp "$RUNNER_TEMP/candidate-root.json" package.json
node "$KARTOTEK_NPM" install --package-lock-only --ignore-scripts --no-audit --no-fund
node --input-type=module <<'JS'
import fs from 'node:fs';
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const old = JSON.parse(fs.readFileSync(process.env.RUNNER_TEMP + '/source-package-lock.json', 'utf8'));
const expected = {'cross-spawn':'7.1.1',glob:'14.0.6',minimatch:'11.0.10',tar:'8.0.2',vite:'8.3.7'};
for (const [name, version] of Object.entries(expected)) {
  const rows = Object.entries(lock.packages).filter(([path]) => path.endsWith('/node_modules/' + name) || path === 'node_modules/' + name);
  console.log(name, rows.map(([path, p]) => [path, p.version]));
  if (!rows.length || rows.some(([, p]) => p.version !== version)) throw new Error('Unexpected lock resolution for ' + name);
}
const keys = new Set([...Object.keys(old.packages), ...Object.keys(lock.packages)]);
const changes = [...keys].filter(path => path.includes('node_modules')).filter(path => {
  const a = old.packages[path], b = lock.packages[path];
  return a?.version !== b?.version || a?.integrity !== b?.integrity || a?.resolved !== b?.resolved;
}).sort().map(path => ({path, before:old.packages[path]?.version || null, after:lock.packages[path]?.version || null, integrityChanged:old.packages[path]?.integrity !== lock.packages[path]?.integrity}));
console.log('LOCKFILE DELTA (review every change before adoption):');
console.log(JSON.stringify(changes, null, 2));
console.log('Changed package paths:', changes.length);
JS
# Git diff omitted: disposable workspace is not a Git checkout.
# Git diff omitted: disposable workspace is not a Git checkout.
# Git diff omitted: disposable workspace is not a Git checkout.
sha256sum package-lock.json
