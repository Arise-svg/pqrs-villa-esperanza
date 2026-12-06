// Copia Chart.js (MIT) desde node_modules a public/vendor para servirlo
// localmente, sin CDN. Uso: npm run vendor (requiere npm install).
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const origen = join(raiz, 'node_modules', 'chart.js');
const destino = join(raiz, 'public', 'vendor');
mkdirSync(destino, { recursive: true });
copyFileSync(join(origen, 'dist', 'chart.umd.min.js'), join(destino, 'chart.umd.min.js'));
copyFileSync(join(origen, 'LICENSE.md'), join(destino, 'LICENSE.chartjs.txt'));
const version = JSON.parse(readFileSync(join(origen, 'package.json'), 'utf8')).version;
console.log(`Chart.js ${version} copiado a public/vendor`);
