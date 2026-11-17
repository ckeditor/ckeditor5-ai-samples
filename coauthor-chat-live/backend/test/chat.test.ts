import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { jwtVerify } from 'jose';
import { z } from 'zod';
import { runAgent } from '../src/agent.js';
import { createApp } from '../src/app.js';
import { createChat, type ChatService } from '../src/chat.js';
import type { DocumentSession } from '../src/coauthor.js';
import { signEditorToken } from '../src/editor-token.js';
import type { ChatRequest, EditMode, User } from '../src/types.js';

const alex: User = { id: 'alex', name: 'Alex Kim' };
const sam: User = { id: 'sam', name: 'Sam Lee' };
const request: ChatRequest = { userId: 'alex', userMsg: 'Rename the heading to Report.', mode: 'suggest' };
const pageConfig = {
  licenseKey: 'license', webSocketUrl: 'wss://example.test/ws', bundleVersion: 'bundle-1', documentId: 'doc', users: [alex, sam],
};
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

async function startApp(t: test.TestContext, chat: ChatService) {
  const server = createServer(createApp(chat, pageConfig, async user => `token-of-${user.id}`));
  t.after(() => server.close());

  return listen(server);
}

// Stands in for a Coauthor session on the live document: one write tool that changes the document, and the record of
// what happened.
function createFakeSession() {
  const state = { html: '<h1>Old</h1>', writes: 0, opened: 0, closed: 0, modes: [] as EditMode[], users: [] as string[] };
  const session: DocumentSession = {
    instructions: 'Coauthor guide.',
    tools: {
      editDocument: tool({
        description: 'Edit the document.',
        inputSchema: z.object({ newHtml: z.string() }),
        execute: async ({ newHtml }) => {
          state.html = newHtml;
          state.writes++;
          return 'Accepted.';
        },
      }),
    },
    finish: async () => ({ edited: state.writes > 0 }),
    close: async () => { state.closed++; },
  };
  const open = async (mode: EditMode, user: User) => {
    state.opened++;
    state.modes.push(mode);
    state.users.push(user.id);
    state.writes = 0;
    return session;
  };

  return { state, open };
}

// Runs the real AI SDK loop and HTTP server; only the model and the Coauthor session are fakes.
test('POST /chat runs the agent in the chosen mode, says whether it edited, and keeps HTML out of history', async t => {
  const model = new MockLanguageModelV4({ doGenerate: [
    call('editDocument', { newHtml: '<h1>Report</h1>' }),
    reply('I renamed the heading to Report.'),
    reply('The heading is Report.'),
  ] });
  const fake = createFakeSession();
  const url = await startApp(t, createChat({
    openDocumentSession: fake.open,
    runAgent: (req, history, session) => runAgent(model, req, history, session),
  }));
  const post = (body: unknown) => fetch(`${url}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const response = await post(request);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.assistantMsg, 'I renamed the heading to Report.');
  assert.equal(data.edited, true);
  assert.equal(data.mode, 'suggest');
  assert.equal(fake.state.html, '<h1>Report</h1>');
  assert.equal(fake.state.closed, 1, 'the session closes after the turn');

  const followup = await post({ conversationId: data.conversationId, userId: 'alex', userMsg: 'What is the heading?', mode: 'direct' });
  assert.equal((await followup.json()).edited, false);
  assert.deepEqual(fake.state.modes, ['suggest', 'direct'], 'every turn opens a session in the mode of that turn');
  const prompt = JSON.stringify(model.doGenerateCalls[2].prompt);
  assert.ok(prompt.includes('Rename the heading to Report.'));
  assert.ok(prompt.includes('Edits made in the document, as suggestions.'));
  assert.ok(!prompt.includes('</h1>'), 'no document HTML is replayed');
  assert.ok(!prompt.includes('tool-call'), 'tool exchanges are not persisted');
  assert.equal(fake.state.closed, 2);

  const conversation = await (await fetch(`${url}/conversations/${data.conversationId}?user=alex`)).json();
  assert.equal(conversation.turns.length, 2);
  assert.equal((await post({ ...request, conversationId: 'unknown' })).status, 404);
  assert.equal((await post({ ...request, mode: 'propose' })).status, 400);
  assert.equal((await post({ ...request, userId: 'nobody' })).status, 400);

  // Each person sees only their own conversations.
  assert.equal((await (await fetch(`${url}/conversations?user=sam`)).json()).conversations.length, 0);
  assert.equal((await fetch(`${url}/conversations/${data.conversationId}?user=sam`)).status, 404);
  assert.equal((await post({ ...request, userId: 'sam', conversationId: data.conversationId })).status, 404);
});

test('the page gets its configuration, and the editor token of the person it names', async t => {
  const url = await startApp(t, createChat({ openDocumentSession: createFakeSession().open, runAgent: async () => ({ text: '' }) }));

  assert.deepEqual(await (await fetch(`${url}/config`)).json(), pageConfig);
  assert.equal(await (await fetch(`${url}/token?user=sam`)).text(), 'token-of-sam');
  assert.equal((await fetch(`${url}/token?user=nobody`)).status, 400);
});

test('the agents of two people work on the document at the same time, each as that person\'s assistant', async () => {
  const fake = createFakeSession();
  let release!: () => void;
  const bothRunning = new Promise<void>(resolve => { release = resolve; });
  let running = 0;
  const chat = createChat({
    openDocumentSession: fake.open,
    runAgent: async () => {
      if (++running === 2) release();
      await bothRunning;
      return { text: 'Done.' };
    },
  });

  const replies = await Promise.all([chat.sendMessage(request, alex), chat.sendMessage({ ...request, userId: 'sam' }, sam)]);

  assert.deepEqual(replies.map(reply => reply.assistantMsg), ['Done.', 'Done.']);
  assert.deepEqual(fake.state.users, ['alex', 'sam']);
});

test('the editor token names the person and lets them write, for the environment', async () => {
  const token = await signEditorToken({ environmentId: 'env-1', accessKey: 'access-key' }, { id: 'user-1', name: 'Demo User' });
  const { payload } = await jwtVerify(token, new TextEncoder().encode('access-key'), { audience: 'env-1' });

  assert.equal(payload.sub, 'user-1');
  assert.deepEqual(payload.user, { name: 'Demo User' });
  assert.deepEqual(payload.auth, { collaboration: { '*': { role: 'writer' } } });
});

test('the agent gets its own tools, the Coauthor tools and the Coauthor guide, and no document content', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [
    call('lookupPolicyFacts', { topic: 'core-hours' }),
    reply('APAC core hours are 09:00–14:00 SGT.'),
  ] });
  const fake = createFakeSession();

  const result = await runAgent(model, request, [], await fake.open('suggest', alex));

  assert.equal(result.text, 'APAC core hours are 09:00–14:00 SGT.');
  const firstCall = model.doGenerateCalls[0];
  assert.deepEqual(firstCall.tools?.map(definition => definition.name).sort(), ['editDocument', 'lookupPolicyFacts']);
  const prompt = JSON.stringify(firstCall.prompt);
  assert.ok(prompt.includes('Coauthor guide.'));
  assert.ok(!prompt.includes('<h1>Old</h1>'), 'the document stays out of the prompt');
  assert.ok(JSON.stringify(model.doGenerateCalls[1].prompt).includes('09:00–14:00 SGT'));
});

test('a turn with no edits says so, and a failed agent still closes the session', async () => {
  const fake = createFakeSession();
  const chat = createChat({
    openDocumentSession: fake.open,
    runAgent: async () => ({ text: 'The heading is Old.' }),
  });
  const response = await chat.sendMessage(request, alex);
  assert.equal(response.edited, false);
  assert.equal(fake.state.closed, 1);

  const failing = createChat({
    openDocumentSession: fake.open,
    runAgent: async () => { throw new Error('Provider failure'); },
  });
  await assert.rejects(failing.sendMessage(request, alex), /Provider failure/);
  assert.equal(fake.state.closed, 2);
});

test('an empty answer cannot silently complete', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('')] });

  await assert.rejects(runAgent(model, request, [], await createFakeSession().open('suggest', alex)), /without an answer/);
});
