import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const REQUIRED_FILES = [
  'README.md',
  '.env.example',
  '.gitignore',
  'package.json',
  'tsconfig.json',
  'backend/src/server.ts',
  'frontend/index.html',
  'frontend/src/main.ts',
  'editor/plugins.ts',
  'editor/bundle.ts',
  'scripts/upload-bundle.ts',
];

const REQUIRED_SCRIPTS: Record<string, string> = {
  start: 'tsx backend/src/server.ts',
  typecheck: 'tsc --noEmit',
  test: 'tsx --test backend/test/*.test.ts',
  'upload-bundle': 'tsx scripts/upload-bundle.ts',
};

const REQUIRED_README_HEADINGS = ['## What you need', '## Run it', '## The files', '## Checks', '## Limits of the example'];

const FORBIDDEN_HTML = [
  { pattern: /<style[\s>]/i, message: 'has a <style> element (AGENTS.md: The look)' },
  { pattern: /\sstyle=/i, message: 'has a style attribute (AGENTS.md: The look)' },
];

type PackageJson = {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

const readJson = (path: string): PackageJson => JSON.parse(readFileSync(path, 'utf8'));

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      return entry.name === 'node_modules' ? [] : listFiles(path);
    }

    return [path];
  });
}

function checkFiles(sample: string): string[] {
  const missing = REQUIRED_FILES.filter(file => !existsSync(join(ROOT, sample, file))).map(
    file => `${sample}: ${file} is missing (AGENTS.md: The shape of a sample)`,
  );
  const tests = existsSync(join(ROOT, sample, 'backend/test'))
    ? readdirSync(join(ROOT, sample, 'backend/test')).filter(file => file.endsWith('.test.ts'))
    : [];
  const css = listFiles(join(ROOT, sample))
    .filter(file => file.endsWith('.css'))
    .map(file => `${relative(ROOT, file)}: a sample has no styles of its own (AGENTS.md: The look)`);

  if (tests.length === 0) {
    missing.push(`${sample}: backend/test has no *.test.ts (AGENTS.md: Tests)`);
  }

  return [...missing, ...css];
}

function checkPackage(sample: string, sharedVersions: Record<string, string>): string[] {
  const path = join(ROOT, sample, 'package.json');

  if (!existsSync(path)) {
    return [];
  }

  const pkg = readJson(path);
  const scripts = Object.entries(REQUIRED_SCRIPTS)
    .filter(([name, command]) => pkg.scripts?.[name] !== command)
    .map(([name, command]) => `${sample}/package.json: the script "${name}" must be "${command}" (AGENTS.md: The shape of a sample)`);
  const versions = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })
    .filter(([name, version]) => sharedVersions[name] !== undefined && sharedVersions[name] !== version)
    .map(([name, version]) => `${sample}/package.json: ${name} is ${version}, shared/ uses ${sharedVersions[name]} (AGENTS.md: Packages)`);

  return [...scripts, ...versions];
}

function checkHtml(sample: string): string[] {
  const path = join(ROOT, sample, 'frontend/index.html');

  if (!existsSync(path)) {
    return [];
  }

  const html = readFileSync(path, 'utf8');

  return FORBIDDEN_HTML.filter(({ pattern }) => pattern.test(html)).map(({ message }) => `${sample}/frontend/index.html ${message}`);
}

function checkReadme(sample: string, rootReadme: string): string[] {
  const path = join(ROOT, sample, 'README.md');
  const problems = rootReadme.includes(`](${sample})`)
    ? []
    : [`README.md: the table of samples has no row for ${sample} (AGENTS.md: Add a sample)`];

  if (!existsSync(path)) {
    return problems;
  }

  const readme = readFileSync(path, 'utf8');
  const headings = REQUIRED_README_HEADINGS.filter(heading => !readme.includes(`\n${heading}\n`)).map(
    heading => `${sample}/README.md has no "${heading}" section (AGENTS.md: The README of a sample)`,
  );

  return [...problems, ...headings];
}

const samples = readdirSync(ROOT).filter(name => name.startsWith('coauthor-'));
const shared = readJson(join(ROOT, 'shared/package.json'));
const sharedVersions = { ...shared.peerDependencies, ...shared.devDependencies };
const rootReadme = readFileSync(join(ROOT, 'README.md'), 'utf8');

const problems = samples.flatMap(sample => [
  ...checkFiles(sample),
  ...checkPackage(sample, sharedVersions),
  ...checkHtml(sample),
  ...checkReadme(sample, rootReadme),
]);

for (const problem of problems) {
  console.error(problem);
}

if (problems.length > 0) {
  console.error(`\n${problems.length} problems in ${samples.length} samples.`);
  process.exitCode = 1;
}
