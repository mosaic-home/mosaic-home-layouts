// Copies the schema and the test cases into a project that uses them, with the commit they came from.
// Usage: node tools/copy.ts <folder in that project>          writes the copy
//        node tools/copy.ts <folder in that project> --check  fails when the copy differs
// With --src, the rules in TypeScript (src/) are part of the copy.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2];
const check = process.argv.includes('--check');
if (!target || target.startsWith('--')) {
  console.error('usage: node tools/copy.ts <folder> [--src] [--check]');
  process.exit(2);
}

const SHARED = ['schema', 'fixtures', ...(process.argv.includes('--src') ? ['src'] : [])];
const git = (...args: string[]): string => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
if (!check && git('status', '--porcelain', '--', ...SHARED)) {
  console.error(`uncommitted changes in ${SHARED.join('/, ')}/: commit them first, so the copy names a commit`);
  process.exit(1);
}

const files = SHARED.flatMap((dir) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name).slice(root.length + 1)));

const different: string[] = [];
for (const file of files) {
  const from = readFileSync(join(root, file));
  const to = resolve(target, file);
  if (existsSync(to) && readFileSync(to).equals(from)) continue;
  different.push(file);
  if (check) continue;
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, from);
}

if (check) {
  console.log(different.length ? `out of date: ${different.join(', ')}` : `${files.length} files up to date`);
  process.exitCode = different.length ? 1 : 0;
} else {
  writeFileSync(resolve(target, 'VERSION'), `mosaic-home-layouts ${git('rev-parse', 'HEAD')}\n`);
  console.log(`${different.length} of ${files.length} files changed`);
}
