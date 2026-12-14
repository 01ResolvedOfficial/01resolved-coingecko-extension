// Bundles the extension into dist/. `--zip` also writes a release zip; `--fixtures` serves recorded API responses
// from .fixtures/ instead of the network (local testing only, never released).
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const zip = process.argv.includes('--zip');
const fixtures = process.argv.includes('--fixtures');
if (zip && fixtures) throw new Error('A release zip never carries fixtures.');

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');

const common = {
  bundle: true,
  minify: true,
  target: 'chrome116',
  legalComments: 'none',
  define: { __FIXTURES__: String(fixtures) },
  loader: { '.css': 'text' },
  logLevel: 'warning',
};
await Promise.all([
  build({ ...common, entryPoints: ['src/background/index.ts'], outfile: 'dist/background.js', format: 'esm' }),
  build({ ...common, entryPoints: ['src/content/index.ts'], outfile: 'dist/content.js', format: 'iife' }),
  build({ ...common, entryPoints: ['src/popup/popup.ts'], outfile: 'dist/popup.js', format: 'iife' }),
]);

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
manifest.version = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (fixtures) {
  if (!existsSync('.fixtures')) throw new Error('No .fixtures/ directory: run `pnpm fixtures` first.');
  manifest.name += ' (fixtures)';
  cpSync('.fixtures', 'dist/fixtures', { recursive: true });
}
writeFileSync('dist/manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
cpSync('src/popup/popup.html', 'dist/popup.html');
cpSync('public/icons', 'dist/icons', { recursive: true });
cpSync('public/fonts', 'dist/fonts', { recursive: true });

if (zip) {
  const name = `01resolved-coingecko-extension-${manifest.version}.zip`;
  rmSync(name, { force: true });
  execFileSync('zip', ['-qr', `../${name}`, '.'], { cwd: 'dist' });
  console.log(`wrote ${name}`);
}
