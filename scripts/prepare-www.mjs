import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'www');

const itemsToCopy = [
  'index.html',
  'manifest.json',
  'service-worker.js',
  'css',
  'js',
  'assets',
  'vendor'
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const item of itemsToCopy) {
  const src = path.join(root, item);
  const dest = path.join(outDir, item);
  if (!fs.existsSync(src)) {
    console.warn(`Skipping missing path: ${item}`);
    continue;
  }
  fs.cpSync(src, dest, { recursive: true });
  console.log(`Copied: ${item}`);
}

console.log('Web assets prepared in www/');
