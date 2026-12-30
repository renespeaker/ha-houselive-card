// Bündelt src/ und three.js zu einer einzigen Datei für HACS.
import { build } from 'esbuild';
await build({ entryPoints: ['src/card.js'], bundle: true, minify: true, format: 'iife', target: 'es2020', charset: 'utf8', legalComments: 'inline',
  banner: { js: '/* ha-houselive-card – erzeugt aus src/, nicht von Hand ändern. Enthält three.js (MIT). */' }, outfile: 'dist/ha-houselive-card.js' });
