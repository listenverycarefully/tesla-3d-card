// npm run build: bundles the card and gives it the version of the model.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const version = createHash('sha256').update(readFileSync('dist/tesla-model-3.txt')).digest('hex').slice(0, 10);
await build({ entryPoints: ['src/card.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/tesla-3d-card.js',
  banner: { js: '/*! Tesla 3D card, MIT. Contains three.js (MIT) and meshoptimizer (MIT). Map: (c) OpenStreetMap contributors, ODbL. Car model: "Tesla 2018 Model 3" by Ameer Studio (uchiha.321abc), CC BY 4.0, changed. See CREDITS.md. */' },
  define: { MODEL_VERSION: JSON.stringify(version) } });
