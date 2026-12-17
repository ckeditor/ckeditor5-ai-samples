import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import test from 'node:test';
import { decodeJwt } from 'jose';
import { CustomSkills } from '../src/skills.js';

type Upload = { method?: string; url?: string; token: string; form: FormData };

async function readUpload(request: IncomingMessage): Promise<Upload> {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }

  const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': request.headers['content-type'] ?? '' } }).formData();

  return { method: request.method, url: request.url, token: (request.headers.authorization ?? '').replace('Bearer ', ''), form };
}

async function startToolkit(t: test.TestContext, status: number) {
  const uploads: Upload[] = [];
  const server = createServer(async (request, response) => {
    uploads.push(await readUpload(request));
    response.writeHead(status, { 'content-type': 'application/json' }).end('{"code":"skill-invalid"}');
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  return { uploads, skills: new CustomSkills({ url: `http://127.0.0.1:${address.port}`, environmentId: 'env-1', accessKey: 'secret' }) };
}

test('the skill goes to the environment as SKILL.md, with a backend token that has toolkit:admin', async t => {
  const { uploads, skills } = await startToolkit(t, 200);
  const file = await readFile(new URL('../../skill/SKILL.md', import.meta.url), 'utf8');

  await skills.upload('product-card', file);

  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].method, 'PUT');
  assert.equal(uploads[0].url, '/toolkit/v1/environments/env-1/skills/product-card');
  assert.deepEqual(decodeJwt(uploads[0].token).auth, { toolkit: { permissions: ['toolkit:admin'], documents: { '*': {} } } });

  const sent = uploads[0].form.get('files');
  assert.ok(sent instanceof File);
  assert.equal(sent.name, 'SKILL.md');
  assert.equal(sent.type, 'text/markdown');
  assert.equal(await sent.text(), file);
});

test('the skill names the configKey that the product card plugin registers', async () => {
  const skill = await readFile(new URL('../../skill/SKILL.md', import.meta.url), 'utf8');
  const plugin = await readFile(new URL('../../editor/product-card.ts', import.meta.url), 'utf8');

  assert.match(skill, /^---\nname: product-card\n/);
  assert.match(skill, /\nconfigKey: productCard\n/);
  assert.match(plugin, /get\('AIEditorConfig'\)\.add\(editor, 'productCard'/);
});

test('a refused upload stops with the answer of Coauthor', async t => {
  const { skills } = await startToolkit(t, 400);

  await assert.rejects(skills.upload('product-card', 'no front matter'), /answered 400: \{"code":"skill-invalid"\}/);
});
