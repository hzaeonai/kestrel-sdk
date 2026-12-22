import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [directory, mode] = process.argv.slice(2);
if (!directory || (mode && mode !== '--commonjs')) {
  throw new Error('Usage: node prepare-types.mjs <declaration directory> [--commonjs]');
}

// Bundler-mode emit preserves extensionless imports and .vue specifiers.
// NodeNext resolves their .js/.cjs equivalents to .d.ts/.d.cts respectively.
const relativeImport = /(\b(?:from\s+|import\s*\(\s*|import\s+))(['"])(\.{1,2}\/[^'"\n]+)\2/g;
for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.d.ts')) continue;
  const file = join(entry.parentPath, entry.name);
  const raw = readFileSync(file, 'utf8');
  const withExtension = (extension) =>
    raw.replace(relativeImport, (_match, prefix, quote, specifier) => {
      const path = specifier.endsWith('.js') ? specifier.slice(0, -3) : specifier;
      return `${prefix}${quote}${path}${extension}${quote}`;
    });
  writeFileSync(file, withExtension('.js'));
  if (mode === '--commonjs')
    writeFileSync(file.replace(/\.d\.ts$/, '.d.cts'), withExtension('.cjs'));
}
