import { build } from 'esbuild';

await build({
  entryPoints: ['tools/manifold-entry.mjs'],
  outfile: 'ui/vendor/manifold.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  external: ['node:module'],
  define: { 'import.meta.url': 'document.baseURI' },
  minify: true,
  loader: { '.wasm': 'binary' },
});
