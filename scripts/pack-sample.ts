// Packs one sample as a folder that works on its own, outside this repository, and zips it:
//
//   npm run pack-sample -- coauthor-chat-snapshot
//
// The result is `dist/<sample>/` and `dist/<sample>.zip`. The sample gets only the files from `shared/` that it
// imports, linked as a local package (`file:./shared`), with pruned `peerDependencies` and its own `shared/README.md`.
// Its own `package-lock.json` is made fresh. `.env`, `.mcp.json`, `node_modules/` and `dist/` stay out.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHARED_ROOT = join(ROOT, 'shared');
const SHARED_PACKAGE = 'ckeditor5-ai-samples-shared';
const LEFT_OUT = new Set(['node_modules', 'dist', '.env', '.mcp.json', '.n8n', '.cache', '.DS_Store']);
const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.css']);

const sample = process.argv[2]?.replace(/\/$/, '');

if (!sample || !existsSync(join(ROOT, sample, 'package.json')) || sample === 'shared') {
  console.error('Name the sample to pack, for example: npm run pack-sample -- coauthor-chat-snapshot');
  process.exit(1);
}

const out = join(ROOT, 'dist', sample);
const outShared = join(out, 'shared');
const copyFilter = (source: string) => !LEFT_OUT.has(basename(source));

rmSync(out, { recursive: true, force: true });
rmSync(`${out}.zip`, { force: true });

// 1. Copy the sample files.
cpSync(join(ROOT, sample), out, { recursive: true, filter: copyFilter });

// 2. Trace only the `shared/` files that this sample imports (directly or transitively) and the npm packages they use.
const { files: usedSharedFiles, packages: usedExternalPackages } = traceSharedUsage(out);

for (const relPath of usedSharedFiles) {
  const destination = join(outShared, relPath);

  mkdirSync(dirname(destination), { recursive: true });
  cpSync(join(SHARED_ROOT, relPath), destination);
}

// 3. Point the sample at its local copy of `shared/` and prune `shared/package.json` and `shared/tsconfig.json`.
const packageJsonPath = join(out, 'package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));

packageJson.dependencies[SHARED_PACKAGE] = 'file:./shared';
writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);

const usedTopDirs = new Set(usedSharedFiles.map(file => file.split('/')[0]));
const sharedPackageJson = JSON.parse(readFileSync(join(SHARED_ROOT, 'package.json'), 'utf8'));

sharedPackageJson.description = 'Helper modules used by this sample.';
delete sharedPackageJson.scripts;

if (sharedPackageJson.exports) {
  sharedPackageJson.exports = Object.fromEntries(
    Object.entries(sharedPackageJson.exports).filter(([key]) => usedTopDirs.has(key.replace(/^\.\//, '').split('/')[0])),
  );
}

if (sharedPackageJson.peerDependencies) {
  sharedPackageJson.peerDependencies = Object.fromEntries(
    Object.entries(sharedPackageJson.peerDependencies).filter(([pkg]) => usedExternalPackages.has(pkg)),
  );
}

writeFileSync(join(outShared, 'package.json'), `${JSON.stringify(sharedPackageJson, null, 2)}\n`);

const sharedTsconfig = JSON.parse(readFileSync(join(SHARED_ROOT, 'tsconfig.json'), 'utf8'));

if (Array.isArray(sharedTsconfig.include)) {
  sharedTsconfig.include = sharedTsconfig.include.filter((entry: string) => usedTopDirs.has(entry));
}

writeFileSync(join(outShared, 'tsconfig.json'), `${JSON.stringify(sharedTsconfig, null, 2)}\n`);
writeFileSync(join(outShared, 'README.md'), renderSharedReadme(usedSharedFiles));

// 4. Rewrite the links in the sample README to point at the local copy.
const readmePath = join(out, 'README.md');

if (existsSync(readmePath)) {
  writeFileSync(readmePath, readFileSync(readmePath, 'utf8').replaceAll('](../shared/', '](shared/').replaceAll('](../shared)', '](shared)'));
}

// 5. Generate a fresh lockfile so `npm ci` works in the folder.
execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund', '--workspaces=false'], {
  cwd: out,
  stdio: 'inherit',
});

// 6. Create the ZIP.
execFileSync('zip', ['-qr', `${sample}.zip`, sample, '-x', '*/node_modules/*'], { cwd: join(ROOT, 'dist'), stdio: 'inherit' });

console.log(`Packed ${sample}: dist/${sample}/ and dist/${sample}.zip (${usedSharedFiles.length} files from shared/)`);

function walkFiles(dir: string): string[] {
  const results: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (LEFT_OUT.has(entry.name)) {
      continue;
    }

    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (CODE_EXTENSIONS.has(extname(entry.name))) {
      results.push(fullPath);
    }
  }

  return results;
}

function extractSpecifiers(filePath: string): string[] {
  const source = readFileSync(filePath, 'utf8');
  const ext = extname(filePath);
  const specifiers: string[] = [];

  if (ext === '.css') {
    const cleaned = source.replace(/\/\*[\s\S]*?\*\//g, '');

    for (const match of cleaned.matchAll(/@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g)) {
      specifiers.push(match[1]);
    }

    return specifiers;
  }

  // Strip block and line comments so comments mentioning imports are ignored.
  const cleaned = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');

  const patterns = [
    /^\s*(?:import|export)\s+(?:type\s+)?(?:[\w$*,\s{}]+?\s+from\s+)?['"]([^'"]+)['"]/gm,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];

  for (const pattern of patterns) {
    for (const match of cleaned.matchAll(pattern)) {
      specifiers.push(match[1]);
    }
  }

  return specifiers;
}

function resolveSharedFile(baseDir: string, specifier: string): string {
  const candidate = posix.normalize(posix.join(baseDir, specifier));
  const options = [candidate];

  if (candidate.endsWith('.js')) {
    options.unshift(`${candidate.slice(0, -3)}.ts`);
  } else if (!extname(candidate)) {
    options.push(`${candidate}.ts`, `${candidate}.js`);
  }

  for (const option of options) {
    if (existsSync(join(SHARED_ROOT, option))) {
      return option;
    }
  }

  throw new Error(`Could not resolve shared file for specifier "${specifier}" from "${baseDir}".`);
}

function packageName(specifier: string): string {
  const parts = specifier.split('/');

  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

function traceSharedUsage(sampleDir: string): { files: string[]; packages: Set<string> } {
  const visited = new Set<string>();
  const queue: string[] = [];
  const packages = new Set<string>();

  for (const file of walkFiles(sampleDir)) {
    for (const specifier of extractSpecifiers(file)) {
      if (specifier.startsWith(`${SHARED_PACKAGE}/`)) {
        const subpath = specifier.slice(SHARED_PACKAGE.length + 1);
        const resolved = resolveSharedFile('', subpath);

        if (!visited.has(resolved)) {
          visited.add(resolved);
          queue.push(resolved);
        }
      }
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    const fullPath = join(SHARED_ROOT, current);
    const currentDir = posix.dirname(current) === '.' ? '' : posix.dirname(current);

    for (const specifier of extractSpecifiers(fullPath)) {
      if (specifier.startsWith('.')) {
        const resolved = resolveSharedFile(currentDir, specifier);

        if (!visited.has(resolved)) {
          visited.add(resolved);
          queue.push(resolved);
        }
      } else if (!specifier.startsWith('node:') && specifier !== SHARED_PACKAGE && !specifier.startsWith(`${SHARED_PACKAGE}/`)) {
        packages.add(packageName(specifier));
      }
    }
  }

  return { files: [...visited].sort(), packages };
}

function readSharedDescriptions(): Map<string, string> {
  const descriptions = new Map<string, string>();
  const readme = readFileSync(join(SHARED_ROOT, 'README.md'), 'utf8');

  for (const match of readme.matchAll(/^\|\s*\[`([^`]+)`\]\([^)]+\)\s*\|\s*(.+?)\s*\|$/gm)) {
    descriptions.set(match[1], match[2]);
  }

  return descriptions;
}

function renderSharedReadme(usedFiles: readonly string[]): string {
  const descriptions = readSharedDescriptions();
  const backendFiles = usedFiles.filter(file => file.startsWith('backend/') || file.startsWith('scripts/'));
  const editorFiles = usedFiles.filter(file => file.startsWith('editor/'));
  const frontendFiles = usedFiles.filter(file => file.startsWith('frontend/'));

  const renderTable = (heading: string, files: readonly string[]) => {
    if (!files.length) {
      return '';
    }

    const rows = files.map(file => {
      const description = descriptions.get(file) ?? 'Helper module.';

      return `| [\`${file}\`](${file}) | ${description} |`;
    });

    return `## ${heading}\n\n| File | What it holds |\n| --- | --- |\n${rows.join('\n')}\n`;
  };

  const blocks = [
    '# Shared helper modules',
    `This sample imports this folder as the local package \`${SHARED_PACKAGE}\` (\`file:./shared\`).`,
    'The package has no build step. The sample runs its TypeScript files as they are, alongside its own.',
    renderTable('Backend', backendFiles).trimEnd(),
    renderTable('Editor', editorFiles).trimEnd(),
    renderTable('Frontend', frontendFiles).trimEnd(),
  ].filter(Boolean);

  return `${blocks.join('\n\n')}\n`;
}
