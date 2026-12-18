import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

export async function buildReviewCard(): Promise<string> {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('card.ts', import.meta.url))],
    bundle: true,
    format: 'esm',
    minify: true,
    write: false,
  });
  const [html, css] = await Promise.all([
    readFile(new URL('card.html', import.meta.url), 'utf8'),
    readFile(new URL('card.css', import.meta.url), 'utf8'),
  ]);
  const script = outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

  return html.replace('__STYLE__', () => `<style>${css}</style>`).replace('__SCRIPT__', () => `<script type="module">${script}</script>`);
}
