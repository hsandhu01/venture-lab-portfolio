import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('src/web', 'dist', { recursive: true });
await cp('src/engine', 'dist/engine', { recursive: true });
// Static hosts have no /api, so mark the build and let the app skip the server probe.
const html = await readFile('dist/index.html', 'utf8');
await writeFile('dist/index.html', html.replace('<head>', '<head>\n  <meta name="venture-lab-runtime" content="static">'));
console.log('Built static apps in dist/ (no external runtime dependencies).');
