import { copyFile, mkdir } from 'node:fs/promises';

const directory = new URL('../.worker-assets/', import.meta.url);
await mkdir(directory, { recursive: true });
await copyFile(new URL('../index.html', import.meta.url), new URL('index.html', directory));
