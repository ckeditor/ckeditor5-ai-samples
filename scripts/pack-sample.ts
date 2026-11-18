// Packs one sample as a folder that works on its own, outside this repository, and zips it:
//
//   npm run pack-sample -- coauthor-chat-snapshot
//
// The result is `dist/<sample>/` and `dist/<sample>.zip`. The sample gets its own copy of `shared/`, linked as a local
// package (`file:./shared`), so its imports do not change. Its own `package-lock.json` is made fresh. `.env`,
// `node_modules/` and `dist/` stay out.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHARED_PACKAGE = 'ckeditor5-ai-samples-shared';
const LEFT_OUT = new Set(['node_modules', 'dist', '.env', '.DS_Store']);

const sample = process.argv[2]?.replace(/\/$/, '');

if (!sample || !existsSync(join(ROOT, sample, 'package.json')) || sample === 'shared') {
  console.error('Name the sample to pack, for example: npm run pack-sample -- coauthor-chat-snapshot');
  process.exit(1);
}

const out = join(ROOT, 'dist', sample);
const copyFilter = (source: string) => !LEFT_OUT.has(basename(source));

rmSync(out, { recursive: true, force: true });
rmSync(`${out}.zip`, { force: true });

// 1. The sample, and the shared package next to its own files. The tests of the shared package stay here.
cpSync(join(ROOT, sample), out, { recursive: true, filter: copyFilter });
cpSync(join(ROOT, 'shared'), join(out, 'shared'), {
  recursive: true,
  filter: source => copyFilter(source) && source !== join(ROOT, 'shared', 'test'),
});

// 2. The sample uses its copy of the shared package.
const packageJsonPath = join(out, 'package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));

packageJson.dependencies[SHARED_PACKAGE] = 'file:./shared';
writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);

const sharedPackageJsonPath = join(out, 'shared', 'package.json');
const sharedPackageJson = JSON.parse(readFileSync(sharedPackageJsonPath, 'utf8'));

delete sharedPackageJson.scripts;
writeFileSync(sharedPackageJsonPath, `${JSON.stringify(sharedPackageJson, null, 2)}\n`);

// 3. The links in the README point at the copy.
const readmePath = join(out, 'README.md');

if (existsSync(readmePath)) {
  writeFileSync(readmePath, readFileSync(readmePath, 'utf8').replaceAll('](../shared/', '](shared/').replaceAll('](../shared)', '](shared)'));
}

// 4. A lockfile of its own, so `npm ci` works in the folder.
execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund', '--workspaces=false'], {
  cwd: out,
  stdio: 'inherit',
});

// 5. The ZIP.
execFileSync('zip', ['-qr', `${sample}.zip`, sample, '-x', '*/node_modules/*'], { cwd: join(ROOT, 'dist'), stdio: 'inherit' });

console.log(`Packed ${sample}: dist/${sample}/ and dist/${sample}.zip`);
