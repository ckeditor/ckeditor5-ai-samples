import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { decodeJwt } from 'jose';
import { z } from 'zod';
import type { LiveDocumentSession, LiveSessionOptions } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { AGENT, ConventionsAgent, MAX_CONVENTIONS, MERGE_INSTRUCTIONS, READ_INSTRUCTIONS, READ_TOOLS } from '../src/agent.js';
import { ContextLibrary } from '../src/context-library.js';
import { DRAFT, SOURCE_DOCUMENTS } from '../src/documents.js';
import { ConventionsJob, type ConventionsJobConfig } from '../src/job.js';
import { AI_PERMISSIONS, CONTEXT, createServerApp, USERS, type PageConfig } from '../src/server.js';
import { describeToolCall, JobEventStream } from '../src/steps.js';
import type { Convention, DocumentFindings, Finding, JobState } from '../src/types.js';

const pageConfig: PageConfig = {
  licenseKey: 'test-license-key',
  webSocketUrl: 'wss://test',
  bundleVersion: 'test-1',
  contextId: CONTEXT.id,
  users: USERS,
  sources: SOURCE_DOCUMENTS.map(({ id, title, owner }) => ({ id, title, owner })),
  draft: { id: DRAFT.id, title: DRAFT.title, owner: DRAFT.owner },
  agent: AGENT,
};
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
const call = (toolName: string, input: object) => ({
  content: [{ type: 'tool-call' as const, toolCallId: toolName, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls' as const, raw: undefined },
  usage,
  warnings: [],
});
const reply = (text: string) => ({
  content: [{ type: 'text' as const, text }],
  finishReason: { unified: 'stop' as const, raw: undefined },
  usage,
  warnings: [],
});
const WORKING_DAYS: Finding = { rule: 'Write "working days".', quote: 'We always write "working days".', from: 'comment' };

async function listen(server: Server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
}

function createFakeCoauthor() {
  const log: string[] = [];
  const open = async ({ documentId = '', actor }: LiveSessionOptions): Promise<LiveDocumentSession> => {
    log.push(`open ${documentId} ${actor.id}`);

    return {
      instructions: 'Coauthor guide.',
      tools: {
        readComments: tool({
          description: 'Read the comments.',
          inputSchema: z.object({}),
          execute: async () => 'Thread 1, resolved: We always write "working days".',
        }),
      },
      readWorkingCopy: async () => ({ html: '', workingCopyVersion: 0 }),
      apply: async () => {
        throw new Error('the job never applies: the agent only reads');
      },
      close: async () => {
        log.push(`close ${documentId} ${actor.id}`);
      },
    };
  };

  return { log, sessions: { open } };
}

function mergeAll(found: readonly DocumentFindings[]): Convention[] {
  return [
    {
      rule: 'Write "working days", not "business days".',
      evidence: found.flatMap(({ documentId, findings }) => findings.map(({ quote, from }) => ({ documentId, quote, from }))),
    },
  ];
}

function jobWith(read: ConventionsJobConfig['agent']['read'], overrides: Partial<ConventionsJobConfig> = {}) {
  const coauthor = createFakeCoauthor();
  const changes: JobState[] = [];
  const written: string[][] = [];
  const job = new ConventionsJob({
    documents: SOURCE_DOCUMENTS,
    sessions: coauthor.sessions,
    agent: { read, merge: async found => mergeAll(found) },
    library: {
      write: async prompts => {
        written.push([...prompts]);
      },
    },
    onChange: state => changes.push(structuredClone(state)),
    ...overrides,
  });

  return { job, coauthor, changes, written };
}

function createFakeAiService(existing: Array<{ type: string; id: string }> | null) {
  const requests: Array<{ method: string; url: string; body: unknown; token: string }> = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];

    for await (const chunk of req) {
      chunks.push(chunk);
    }

    const text = Buffer.concat(chunks).toString();
    const token = (req.headers.authorization ?? '').replace('Bearer ', '');

    requests.push({ method: req.method ?? '', url: req.url ?? '', body: text ? JSON.parse(text) : undefined, token });

    if (req.method === 'GET') {
      res.writeHead(existing ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(existing ? { id: CONTEXT.id, items: existing } : { message: 'Context not found' }));

      return;
    }

    if (req.method === 'DELETE') {
      res.writeHead(204).end();

      return;
    }

    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'new-id' }));
  });

  return { server, requests };
}

test('a run reads every recent document as the agent, and writes one prompt per convention to the context', async () => {
  const { job, coauthor, changes, written } = jobWith(async (document, _session, onToolCall) => {
    assert.ok(onToolCall, 'the job records the steps of the agent');
    onToolCall({ toolCall: { toolName: 'readDocument', input: {} }, toolOutput: { type: 'tool-result', output: '<h2>…</h2>' } });
    onToolCall({ toolCall: { toolName: 'readComments', input: {} }, toolOutput: { type: 'tool-result', output: 'Thread 1' } });

    return document.id === 'onboarding-guide' ? [] : [WORKING_DAYS];
  });

  await job.run();

  assert.equal(job.state.status, 'done');
  assert.equal(changes[0].status, 'running');
  assert.deepEqual(written, [['Write "working days", not "business days".']]);
  assert.deepEqual(job.state.conventions, [
    {
      rule: 'Write "working days", not "business days".',
      evidence: [
        { documentId: 'hybrid-work-policy', quote: WORKING_DAYS.quote, from: 'comment' },
        { documentId: 'parental-leave-policy', quote: WORKING_DAYS.quote, from: 'comment' },
      ],
    },
  ]);
  assert.ok(job.state.writtenAt, 'the page shows when the context was written');

  for (const document of SOURCE_DOCUMENTS) {
    const progress = job.state.documents[document.id];

    assert.equal(progress.status, 'done');
    assert.equal(progress.findings, document.id === 'onboarding-guide' ? 0 : 1);
    assert.deepEqual(
      progress.steps.map(step => step.text),
      ['Opened the live document', 'Read the document', 'Read the comments'],
    );
    assert.ok(coauthor.log.includes(`open ${document.id} ${AGENT.id}`));
    assert.ok(coauthor.log.includes(`close ${document.id} ${AGENT.id}`));
  }

  assert.equal(coauthor.log.length, SOURCE_DOCUMENTS.length * 2, 'the draft is not a source of conventions');
});

test('a document that the agent cannot read stops only itself: the others still give the conventions', async () => {
  const { job, coauthor, written } = jobWith(async document => {
    if (document.id === 'hybrid-work-policy') throw new Error('The model is not available.');

    return [WORKING_DAYS];
  });

  await job.run();

  assert.equal(job.state.status, 'done');
  assert.equal(job.state.documents['hybrid-work-policy'].status, 'error');
  assert.equal(job.state.documents['hybrid-work-policy'].summary, 'The model is not available.');
  assert.ok(coauthor.log.includes(`close hybrid-work-policy ${AGENT.id}`), 'the session of the failed document closes');
  assert.equal(written.length, 1);
  assert.deepEqual(
    job.state.conventions[0].evidence.map(evidence => evidence.documentId),
    ['parental-leave-policy', 'onboarding-guide'],
  );
});

test('a run without findings fails and leaves the context and the conventions of the last run as they are', async () => {
  let empty = false;
  const { job, written } = jobWith(async () => (empty ? [] : [WORKING_DAYS]));

  await job.run();
  const writtenAt = job.state.writtenAt;

  empty = true;
  await job.run();

  assert.equal(job.state.status, 'failed');
  assert.match(job.state.error ?? '', /found no conventions/);
  assert.equal(written.length, 1, 'the second run writes nothing');
  assert.equal(job.state.conventions.length, 1);
  assert.equal(job.state.writtenAt, writtenAt);
});

test('a run whose context cannot be written fails and says why', async () => {
  const { job } = jobWith(async () => [WORKING_DAYS], {
    library: {
      write: async () => {
        throw new Error('CKEditor AI POST /admin/contexts failed (HTTP 403): no ai:admin');
      },
    },
  });

  await job.run();

  assert.equal(job.state.status, 'failed');
  assert.match(job.state.error ?? '', /HTTP 403/);
  assert.deepEqual(job.state.conventions, []);
});

test('POST /job/run starts one run at a time, and the page follows it on /job/events and reads it from /job', async t => {
  let release = () => {};
  const gate = new Promise<void>(done => {
    release = done;
  });
  const events = new JobEventStream();
  const { job } = jobWith(
    async () => {
      await gate;

      return [WORKING_DAYS];
    },
    { onChange: state => events.emit(state) },
  );
  const server = createServer(createServerApp({ job, events, pageConfig, signEditorToken: async user => `token-of-${user.id}` }));
  t.after(() => server.close());
  const url = await listen(server);
  const connection = new AbortController();
  t.after(() => connection.abort());

  const eventStream = await fetch(`${url}/job/events`, { signal: connection.signal });
  const reader = eventStream.body!.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);

  assert.equal(JSON.parse(first.replace('data: ', '')).status, 'idle');

  assert.equal((await fetch(`${url}/job/run`, { method: 'POST' })).status, 202);
  assert.equal((await fetch(`${url}/job/run`, { method: 'POST' })).status, 409, 'one run at a time');

  release();

  let seen = '';

  while (!seen.includes('"status":"done"')) {
    seen += new TextDecoder().decode((await reader.read()).value);
  }

  const state: JobState = await (await fetch(`${url}/job`)).json();

  assert.equal(state.status, 'done');
  assert.equal(state.conventions[0].rule, 'Write "working days", not "business days".');
  assert.ok(state.writtenAt);

  const config = await (await fetch(`${url}/config`)).json();

  assert.equal(config.contextId, 'house-conventions');
  assert.equal(config.draft.id, DRAFT.id);
  assert.equal(await (await fetch(`${url}/token?user=alex`)).text(), 'token-of-alex');
  assert.equal((await fetch(`${url}/token?user=nobody`)).status, 400);
});

test('the editor token of a person lets Quick Actions and Review use the context', () => {
  assert.ok(AI_PERMISSIONS.includes('ai:contexts:house-conventions'));
  assert.ok(!AI_PERMISSIONS.includes('ai:admin'), 'only the backend writes the context');
});

test('the agent gets the read tools of Coauthor and the title of the document, and returns its findings', async () => {
  const prompts: string[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: async ({ prompt, tools }) => {
      prompts.push(JSON.stringify(prompt));
      assert.deepEqual(
        tools?.map(candidate => candidate.name),
        ['readComments'],
      );

      if (!prompt.some(message => message.role === 'tool')) {
        return call('readComments', {});
      }

      return reply(JSON.stringify({ findings: [WORKING_DAYS] }));
    },
  });
  const coauthor = createFakeCoauthor();
  const session = await coauthor.sessions.open({ documentId: 'hybrid-work-policy', actor: AGENT });
  const steps: string[] = [];

  const findings = await new ConventionsAgent(model).read(SOURCE_DOCUMENTS[0], session, event => steps.push(event.toolCall.toolName));

  assert.deepEqual(findings, [WORKING_DAYS]);
  assert.deepEqual(steps, ['readComments']);
  assert.ok(prompts[0].includes(READ_INSTRUCTIONS.slice(0, 60)));
  assert.ok(prompts[0].includes('Coauthor guide.'));
  assert.ok(prompts[0].includes('Hybrid work policy'));
  assert.ok(!prompts[0].includes('probation period'), 'the agent reads the document with the tools, not from the prompt');
  assert.deepEqual(READ_TOOLS, ['readDocument', 'searchDocument', 'readComments', 'readSuggestions'], 'the agent gets no write tool');
});

test('the merge gets the findings of every document, and keeps the list short', async () => {
  const found: DocumentFindings[] = [{ documentId: 'hybrid-work-policy', title: 'Hybrid work policy', findings: [WORKING_DAYS] }];
  const many = Array.from({ length: MAX_CONVENTIONS + 3 }, (_, index) => ({
    rule: `Rule ${index + 1}.`,
    evidence: [{ documentId: 'hybrid-work-policy', quote: 'A quote.', from: 'text' }],
  }));
  let prompt = '';
  const model = new MockLanguageModelV4({
    doGenerate: async options => {
      prompt = JSON.stringify(options.prompt);

      return reply(JSON.stringify({ conventions: many }));
    },
  });

  const conventions = await new ConventionsAgent(model).merge(found);

  assert.equal(conventions.length, MAX_CONVENTIONS);
  assert.equal(conventions[0].rule, 'Rule 1.');
  assert.ok(prompt.includes(MERGE_INSTRUCTIONS.slice(0, 60)));
  assert.ok(prompt.includes('hybrid-work-policy'));
  assert.ok(prompt.includes('We always write'));
});

test('the context library creates the context when it is missing, as an administrator', async t => {
  const { server, requests } = createFakeAiService(null);
  t.after(() => server.close());
  const library = new ContextLibrary({
    serviceUrl: `${await listen(server)}/v1`,
    environmentId: 'env-1',
    accessKey: 'key',
    context: CONTEXT,
  });

  await library.write(['Write "working days", not "business days".', 'Write "Employee" with a capital letter.']);

  assert.deepEqual(
    requests.map(({ method, url, body }) => ({ method, url, body })),
    [
      { method: 'GET', url: '/v1/admin/contexts/house-conventions', body: undefined },
      { method: 'POST', url: '/v1/admin/contexts', body: CONTEXT },
      {
        method: 'POST',
        url: '/v1/admin/contexts/house-conventions/prompts',
        body: { content: 'Write "working days", not "business days".' },
      },
      { method: 'POST', url: '/v1/admin/contexts/house-conventions/prompts', body: { content: 'Write "Employee" with a capital letter.' } },
    ],
  );

  const claims = decodeJwt(requests[0].token);

  assert.equal(claims.aud, 'env-1');
  assert.deepEqual(claims.auth, { ai: { permissions: ['ai:admin'] } });
});

test('the context library replaces the prompts of the context, and leaves its files', async t => {
  const { server, requests } = createFakeAiService([
    { type: 'prompt', id: 'old-1' },
    { type: 'file', id: 'file-1' },
    { type: 'prompt', id: 'old-2' },
  ]);
  t.after(() => server.close());
  const library = new ContextLibrary({
    serviceUrl: `${await listen(server)}/v1`,
    environmentId: 'env-1',
    accessKey: 'key',
    context: CONTEXT,
  });

  await library.write(['Write "working days", not "business days".']);

  assert.deepEqual(
    requests.map(({ method, url }) => `${method} ${url}`),
    [
      'GET /v1/admin/contexts/house-conventions',
      'DELETE /v1/admin/contexts/house-conventions/prompts/old-1',
      'DELETE /v1/admin/contexts/house-conventions/prompts/old-2',
      'POST /v1/admin/contexts/house-conventions/prompts',
    ],
  );
});

test('the context library says which call the AI Service refused', async t => {
  const server = createServer((_req, res) => {
    res.writeHead(403).end('Missing permissions');
  });
  t.after(() => server.close());
  const library = new ContextLibrary({
    serviceUrl: `${await listen(server)}/v1`,
    environmentId: 'env-1',
    accessKey: 'key',
    context: CONTEXT,
  });

  await assert.rejects(library.write([]), /GET \/admin\/contexts\/house-conventions failed \(HTTP 403\): Missing permissions/);
});

test('the recent documents follow the conventions, the draft breaks them, and each comment is on text that occurs once', () => {
  for (const document of SOURCE_DOCUMENTS) {
    assert.ok(!/business days|HR department|employee/.test(document.html), `${document.id} follows the conventions`);

    for (const comment of document.comments) {
      assert.equal(document.html.split(comment.text).length, 2, `"${comment.text}" occurs once in ${document.id}`);
    }
  }

  assert.match(DRAFT.html, /business days/);
  assert.match(DRAFT.html, /the HR department/);
  assert.match(DRAFT.html, /15\/04\/2027/);
  assert.deepEqual(DRAFT.comments, []);
});

test('a step names the read tool of Coauthor that the agent called', () => {
  assert.deepEqual(
    describeToolCall({
      toolCall: { toolName: 'searchDocument', input: { query: 'business days' } },
      toolOutput: { type: 'tool-result', output: '0 occurrences' },
    }),
    { kind: 'read', text: 'Searched for “business days”', call: 'MCP tool: searchDocument' },
  );
});
