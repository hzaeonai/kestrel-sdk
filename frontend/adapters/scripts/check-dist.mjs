import { readFileSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const vue = JSON.parse(readFileSync(new URL('../sdk/package.json', root), 'utf8'));
if (pkg.version !== vue.version) throw new Error('Web and Vue package versions must match');

for (const entry of Object.values(pkg.exports)) {
  for (const file of typeof entry === 'string' ? [entry] : Object.values(entry)) {
    if (!statSync(new URL(file, root)).isFile()) throw new Error(`Missing export: ${file}`);
  }
}
for (const file of ['README.md', 'LICENSE', 'NOTICE']) {
  if (!pkg.files.includes(file) || !statSync(new URL(file, root)).size) {
    throw new Error(`Required npm package file is missing: ${file}`);
  }
}
const { defineKestrelElement } = await import(new URL(pkg.exports['.'].import, root));
if (defineKestrelElement() !== undefined) throw new Error('Web SDK registered a custom element during SSR');
const { KestrelCaptcha } = await import(new URL(pkg.exports['./react'].import, root));
if (typeof KestrelCaptcha !== 'function') throw new Error('React component export is missing');
