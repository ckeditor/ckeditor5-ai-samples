import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { createChat } from '../src/chat.js';
import { runAgent } from '../src/agent.js';
import { toSnapshotTarget, type DocumentSession } from '../src/coauthor.js';
import type { ChatRequest } from '../src/types.js';

const request: ChatRequest = {
  userMsg: 'Rename the heading to Report.',
  applyMode: 'propose',
  snapshot: {
    channelId: 'd',
    sessionId: 's',
    version: 5,
    content: { main: '<h1 data-id="browser-id">Old</h1>' },
    selection: {},
    editorConfig: { heading: { options: [{ view: 'h1', title: 'Heading 1' }] } },
    // Fields the backend does not know about must survive the round trip.
    futureField: { kept: true },
  },
  collaborationData: { commentThreads: [], suggestions: [] },
};
const editedHtml = '<h1 data-id="browser-id">Report</h1>';
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
const call = (toolName: string, input: object) => ({
  content: [{ type: 'tool-call' as const, toolCallId: toolName, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls' as const, raw: undefined }, usage, warnings: [],
});
const reply = (text: string) => ({
  content: [{ type: 'text' as const, text }],
  finishReason: { unified: 'stop' as const, raw: undefined }, usage, warnings: [],
});
async function listen(server: Server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
}

// Stands in for a Coauthor session: one write tool that changes the working copy, and the record of what happened.
function createFakeSession() {
  const state = { workingCopy: null as string | null, opened: 0, closed: 0, requests: [] as ChatRequest[] };
  const session: DocumentSession = {
    instructions: 'Coauthor guide.',
    tools: {
      editDocument: tool({
        description: 'Edit the working copy.',
        inputSchema: z.object({ newHtml: z.string() }),
        execute: async ({ newHtml }) => {
          state.workingCopy = newHtml;
          return 'Accepted.';
        },
      }),
    },
    readEdits: async () => state.workingCopy,
    close: async () => { state.closed++; },
  };
  const open = async (chatRequest: ChatRequest) => {
    state.opened++;
    state.requests.push(chatRequest);
    state.workingCopy = null;
    return session;
  };

  return { state, open };
}

// Runs the real AI SDK loop and HTTP server; only the model and the Coauthor session are fakes.
test('POST returns the working copy with the browser snapshot, and keeps HTML out of history', async t => {
  const model = new MockLanguageModelV4({ doGenerate: [
    call('editDocument', { newHtml: editedHtml }),
    reply('I renamed the heading to Report.'),
    reply('The heading is Report.'),
  ] });
  const fake = createFakeSession();
  const app = createApp(createChat({
    openDocumentSession: fake.open,
    runAgent: (req, history, session) => runAgent(model, req, history, session),
  }), { licenseKey: 'test-license-key' });
  const server = createServer(app);
  t.after(() => server.close());
  const url = await listen(server);
  const post = (body: unknown) => fetch(`${url}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const response = await post({ ...request, applyMode: 'suggest' });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.proposal, { snapshot: request.snapshot, modifiedHtml: editedHtml });
  assert.equal(data.applyMode, 'suggest');
  assert.equal(data.assistantMsg, 'I renamed the heading to Report.');
  assert.equal(fake.state.closed, 1, 'the session closes after the turn');

  const followup = await post({ ...request, conversationId: data.conversationId, userMsg: 'What is the heading?', snapshot: {
    ...request.snapshot, version: 6, content: { main: '<h1 data-id="b">Report</h1>' },
  } });
  assert.equal((await followup.json()).proposal, null);
  const prompt = JSON.stringify(model.doGenerateCalls[2].prompt);
  assert.ok(prompt.includes('Rename the heading to Report.'));
  assert.ok(prompt.includes('Edits added to the document as suggestions.'));
  assert.ok(!prompt.includes('</h1>'), 'no document HTML is replayed');
  assert.ok(!prompt.includes('tool-call'), 'tool exchanges are not persisted');
  assert.equal(fake.state.opened, 2, 'every turn opens a session on the document of that turn');
  assert.equal(fake.state.closed, 2);
  assert.equal((await post({ ...request, conversationId: 'unknown' })).status, 404);
  assert.equal((await post({ userMsg: 'Missing snapshot' })).status, 400);
});

test('the decisions on the proposed changes are saved with the reply, and come back with the conversation', async t => {
  const fake = createFakeSession();
  const chat = createChat({
    openDocumentSession: fake.open,
    runAgent: async () => {
      fake.state.workingCopy = editedHtml;
      return { text: 'I renamed the heading.' };
    },
  });
  const server = createServer(createApp(chat, { licenseKey: 'test-license-key' }));
  t.after(() => server.close());
  const url = await listen(server);
  const turn = await chat.sendMessage(request);
  const put = (path: string, body: unknown) => fetch(`${url}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const reviewPath = `/conversations/${turn.conversationId}/turns/${turn.id}/review`;

  assert.equal((await put(reviewPath, { states: ['accepted', 'rejected'] })).status, 204);
  const conversation = await (await fetch(`${url}/conversations/${turn.conversationId}`)).json();
  assert.deepEqual(conversation.turns[0].reviewStates, ['accepted', 'rejected']);
  assert.equal((await put(reviewPath, { states: ['applied'] })).status, 400);
  assert.equal((await put(`/conversations/${turn.conversationId}/turns/unknown/review`, { states: [] })).status, 404);
});

test('the agent gets its own tools, the Coauthor tools and the Coauthor guide, and no document content', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [
    call('lookupPolicyFacts', { topic: 'core-hours' }),
    reply('APAC core hours are 09:00–14:00 SGT.'),
  ] });
  const html = `<h2 data-id="a">Remote work policy</h2><p data-id="b">${'x'.repeat(500)}</p>`;
  const fake = createFakeSession();

  const result = await runAgent(model, { ...request, snapshot: { ...request.snapshot, content: { main: html } } }, [],
    await fake.open(request));

  assert.equal(result.text, 'APAC core hours are 09:00–14:00 SGT.');
  const firstCall = model.doGenerateCalls[0];
  assert.deepEqual(firstCall.tools?.map(definition => definition.name).sort(), ['editDocument', 'lookupPolicyFacts']);
  const prompt = JSON.stringify(firstCall.prompt);
  assert.ok(prompt.includes('Coauthor guide.'));
  assert.ok(!prompt.includes('Remote work policy'), 'the document stays out of the prompt');
  assert.ok(!prompt.includes('x'.repeat(100)), 'the document stays out of the prompt');
  assert.ok(JSON.stringify(model.doGenerateCalls[1].prompt).includes('09:00–14:00 SGT'));
});

test('a turn with no edits has no proposal, and a failed agent still closes the session', async () => {
  const fake = createFakeSession();
  const chat = createChat({
    openDocumentSession: fake.open,
    runAgent: async () => ({ text: 'The heading is Old.' }),
  });
  const response = await chat.sendMessage(request);
  assert.equal(response.proposal, null);
  assert.equal(fake.state.closed, 1);

  const failing = createChat({
    openDocumentSession: fake.open,
    runAgent: async () => { throw new Error('Provider failure'); },
  });
  await assert.rejects(failing.sendMessage(request), /Provider failure/);
  assert.equal(fake.state.closed, 2);
});

test('an empty answer cannot silently complete', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('')] });

  await assert.rejects(runAgent(model, request, [], await createFakeSession().open(request)), /without an answer/);
});

test('the snapshot target carries the snapshot unchanged, and the threads and suggestions in the fields of an export', () => {
  const target = toSnapshotTarget(request.snapshot, {
    commentThreads: [{
      threadId: 't1',
      comments: [{ commentId: 'c1', authorId: 'u2', content: '<p>Why?</p>', createdAt: '2026-09-28T09:15:00.000Z' }],
      context: { type: 'text', value: 'Text' },
      resolvedAt: null,
      unlinkedAt: null,
    }],
    suggestions: [{ id: 's1', type: 'deletion', authorId: 'u1', createdAt: '2026-10-08T18:20:57.107Z', data: null, attributes: {} }],
  });

  assert.deepEqual(target, {
    snapshot: request.snapshot,
    threads: [{
      id: 't1', author_id: 'u2', created_at: '2026-09-28T09:15:00.000Z', context: { type: 'text', value: 'Text' },
      resolved_at: null, resolved_by: null, unlinked_at: null,
    }],
    comments: [{ id: 'c1', thread_id: 't1', content: '<p>Why?</p>', user: { id: 'u2' }, created_at: '2026-09-28T09:15:00.000Z' }],
    suggestions: [{
      id: 's1', type: 'deletion', author_id: 'u1', created_at: '2026-10-08T18:20:57.107Z', has_comments: false, data: null,
      attributes: {},
    }],
  });
});
