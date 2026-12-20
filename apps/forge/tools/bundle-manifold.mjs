import { build } from 'esbuild';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const result = await build({
  entryPoints: ['tools/manifold-entry.mjs'],
  outfile: 'ui/vendor/manifold.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  external: ['node:module'],
  define: { 'import.meta.url': 'document.baseURI' },
  minify: true,
  metafile: true,
  loader: { '.wasm': 'binary' },
});

mkdirSync('build', {recursive:true});
const wasm = readFileSync('node_modules/manifold-3d/manifold.wasm');
const module = new WebAssembly.Module(wasm);
writeFileSync('build/manifold-attribution.json', JSON.stringify({
  inputs: Object.keys(Object.values(result.metafile.outputs)[0].inputs).sort(),
  bundleGitBlob: createHash('sha1').update(`blob ${readFileSync('ui/vendor/manifold.js').length}\0`).update(readFileSync('ui/vendor/manifold.js')).digest('hex'),
  wasmSHA256: createHash('sha256').update(wasm).digest('hex'),
  imports: WebAssembly.Module.imports(module), exports: WebAssembly.Module.exports(module),
  producers: WebAssembly.Module.customSections(module,'producers').map(x=>Buffer.from(x).toString('utf8'))
}, null, 2)+'\n');
