import { build } from 'esbuild';
await build({
  entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify: true, sourcemap: false,
  target: ['es2020', 'safari14'], outfile: 'docs/app.js', legalComments: 'none',
});
console.log('docs/app.js kész');
