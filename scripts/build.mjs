import { cp, mkdir, rm } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('src/web', 'dist', { recursive: true });
await cp('src/engine', 'dist/engine', { recursive: true });
console.log('Built static apps in dist/ (no external runtime dependencies).');
