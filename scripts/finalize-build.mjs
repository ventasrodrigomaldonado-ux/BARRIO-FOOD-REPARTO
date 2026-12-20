import { rename } from 'node:fs/promises';
import { resolve } from 'node:path';

const builtPage = resolve(process.cwd(), 'dist', 'app.html');
const entryPage = resolve(process.cwd(), 'dist', 'index.html');

await rename(builtPage, entryPage);
