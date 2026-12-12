// `pnpm cms`: the site plus the Keystatic editor at http://127.0.0.1:4321/keystatic, saving to this folder.
// Runs Astro in Node (no Cloudflare adapter) so Keystatic can write files. See docs/cms.md.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const astro = fileURLToPath(new URL('../node_modules/astro/bin/astro.mjs', import.meta.url));
const child = spawn(process.execPath, [astro, 'dev', '--host', '127.0.0.1', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, PK_CMS: '1' },
});
child.on('exit', (code) => process.exit(code ?? 0));
