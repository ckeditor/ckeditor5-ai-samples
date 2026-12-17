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
  'scripts/upload-bundle.ts',
];

const REQUIRED_SCRIPTS: Record<string, string> = {
  start: 'tsx backend/src/server.ts',
  typecheck: 'tsc --noEmit',
  test: 'tsx --test backend/test/*.test.ts',
  'upload-bundle': 'tsx scripts/upload-bundle.ts',
};

const REQUIRED_README_HEADINGS = ['## What you need', '## Run it', '## The files', '## Checks', '## Limits of the example'];

const REQUIRED_STYLES = [
  'ckeditor5/ckeditor5.css',
  'ckeditor5-premium-features/ckeditor5-premium-features.css',
  'ckeditor5-ai-samples-shared/frontend/workspace.css',
];

const FORBIDDEN_HTML = [
  { pattern: /<style[\s>]/i, message: 'has a <style> element (AGENTS.md: The look)' },
  { pattern: /\sstyle=/i, message: 'has a style attribute (AGENTS.md: The look)' },
];

type PackageJson = {
  engines?: { node?: string };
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

  if (tests.length === 0) {
    missing.push(`${sample}: backend/test has no *.test.ts (AGENTS.md: Tests)`);
  }

  return missing;
}

function checkStyles(sample: string): string[] {
  const frontend = join(ROOT, sample, 'frontend');

  if (!existsSync(frontend)) {
    return [];
  }

  const imports = listFiles(frontend)
    .filter(file => file.endsWith('.ts'))
    .flatMap(file =>
      [...readFileSync(file, 'utf8').matchAll(/^import '([^']+\.css)';$/gm)].map(([, style]) => ({
        file: relative(ROOT, file),
        stylesheet: style,
      })),
    );
  const missing = REQUIRED_STYLES.filter(style => !imports.some(entry => entry.stylesheet === style)).map(
    style => `${sample}/frontend: the page does not import '${style}' (AGENTS.md: The look)`,
  );
  const forbidden = imports
    .filter(({ stylesheet }) => !REQUIRED_STYLES.includes(stylesheet) && !stylesheet.startsWith('./'))
    .map(({ file, stylesheet }) => `${file}: imports '${stylesheet}', which is not a style of the samples (AGENTS.md: The look)`);

  return [...missing, ...forbidden];
}

function checkPackage(sample: string, sharedVersions: Record<string, string>, node: string): string[] {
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

  const engines =
    pkg.engines?.node === node
      ? []
      : [`${sample}/package.json: engines.node is ${pkg.engines?.node}, the root needs ${node} (AGENTS.md: Packages)`];

  return [...scripts, ...versions, ...engines];
}

function checkHtml(sample: string): string[] {
  const path = join(ROOT, sample, 'frontend/index.html');

  if (!existsSync(path)) {
    return [];
  }

  const html = readFileSync(path, 'utf8');

  return FORBIDDEN_HTML.filter(({ pattern }) => pattern.test(html)).map(({ message }) => `${sample}/frontend/index.html ${message}`);
}

function checkReadme(sample: string, rootReadme: string, node: string): string[] {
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

  const nodeText = `Node.js ${node.replace('>=', '')} or later`;
  const nodeVersion = readme.includes(nodeText)
    ? []
    : [`${sample}/README.md does not say "${nodeText}" under "What you need" (AGENTS.md: Packages)`];

  return [...problems, ...headings, ...nodeVersion];
}

const samples = readdirSync(ROOT).filter(name => name.startsWith('coauthor-'));
const shared = readJson(join(ROOT, 'shared/package.json'));
const sharedVersions = { ...shared.peerDependencies, ...shared.devDependencies };
const rootReadme = readFileSync(join(ROOT, 'README.md'), 'utf8');
const node = readJson(join(ROOT, 'package.json')).engines?.node ?? '';

const problems = samples.flatMap(sample => [
  ...checkFiles(sample),
  ...checkStyles(sample),
  ...checkPackage(sample, sharedVersions, node),
  ...checkHtml(sample),
  ...checkReadme(sample, rootReadme, node),
]);

for (const problem of problems) {
  console.error(problem);
}

if (problems.length > 0) {
  console.error(`\n${problems.length} problems in ${samples.length} samples.`);
  process.exitCode = 1;
}
