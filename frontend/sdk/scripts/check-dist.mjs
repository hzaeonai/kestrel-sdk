import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const required = [
  'dist/kestrel-vue3.js',
  'dist/kestrel-vue3.umd.cjs',
  'dist/style.css',
  'dist/index.d.ts',
  'dist/index.d.cts',
];

const missing = required.filter((file) => !existsSync(join(root, file)));
if (missing.length > 0) {
  console.error(`[check-dist] missing build artifacts: ${missing.join(', ')}`);
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const dot = pkg.exports?.['.'];
if (
  dot?.import?.default !== './dist/kestrel-vue3.js' ||
  dot.import.types !== './dist/index.d.ts' ||
  dot.require?.default !== './dist/kestrel-vue3.umd.cjs' ||
  dot.require.types !== './dist/index.d.cts'
) {
  console.error('[check-dist] package.json exports["."] does not match the built files');
  process.exit(1);
}
if (pkg.exports?.['./style.css'] !== './dist/style.css') {
  console.error('[check-dist] package.json exports["./style.css"] does not match dist/style.css');
  process.exit(1);
}

const esm = readFileSync(join(root, 'dist/kestrel-vue3.js'), 'utf8');
if (!esm.includes('KestrelCaptcha')) {
  console.error('[check-dist] ESM bundle does not export KestrelCaptcha');
  process.exit(1);
}

const { SDK_VERSION } = await import(pathToFileURL(join(root, dot.import.default)).href);
if (SDK_VERSION !== pkg.version) {
  throw new Error(`Built SDK_VERSION ${SDK_VERSION} does not match package version ${pkg.version}`);
}
for (const file of ['README.md', 'LICENSE', 'NOTICE']) {
  if (!pkg.files.includes(file) || !statSync(join(root, file)).size) {
    throw new Error(`Required npm package file is missing: ${file}`);
  }
}
if (!pkg.repository?.url || !pkg.homepage) throw new Error('Missing SDK source metadata');

const summary = required.map((file) => {
  const bytes = statSync(join(root, file)).size;
  return `${file} (${bytes} bytes)`;
});
console.log(`[check-dist] ok: ${summary.join(', ')}`);
