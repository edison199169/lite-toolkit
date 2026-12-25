import { copyFile, mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(packageRoot, '../studio/src/styles.css');
const target = resolve(packageRoot, 'dist/style.css');

await rm(target, { recursive: true, force: true });
await mkdir(dirname(target), { recursive: true });
await copyFile(source, target);
