import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import type { CoauthorActor, SnapshotSessionTarget } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { z } from 'zod';
import { PolicyChatAgent } from '../src/agent.js';
import { ProposeChatService, type ProposeDocumentSession, type SnapshotSessionOpener } from '../src/chat.js';
import { createServerApp } from '../src/server.js';
import type { ChatRequest, User } from '../src/types.js';

const alex: User = { id: 'alex', name: 'Alex Kim' };
const sam: User = { id: 'sam', name: 'Sam Lee' };
const request: ChatRequest = {
  userId: 'alex',
  userMsg: 'Rename the heading to Report.',
  snapshot: {
    channelId: 'doc',
    sessionId: 'rtc-session',
    version: 5,
    content: { main: '<h1 data-id="browser-id">Old</h1>' },
    selection: {},
    editorConfig: { heading: { options: [{ view: 'h1', title: 'Heading 1' }] } },
    futureField: { kept: true },
  },
  collaborationData: { commentThreads: [], suggestions: [] },
};
const editedHtml = '<h1 data-id="browser-id">Report</h1>';
const pageConfig = {
  licenseKey: 'license',
  webSocketUrl: 'wss://example.test/ws',
  bundleVersion: 'bundle-1',
  documentId: 'doc',
  users: [alex, sam],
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

async function listen(server: Server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  return `http://127.0.0.1:${address.port}`;
}

async function startApp(t: test.TestContext, chat: ProposeChatService) {
  const server = createServer(createServerApp(chat, pageConfig, async user => `token-of-${user.id}`));
  t.after(() => server.close());

  return listen(server);
}

class FakeSnapshotSessions implements SnapshotSessionOpener {
  workingCopy: string | null = null;
  readEditsError: Error | null = null;
  opened = 0;
  closed = 0;
  readonly targets: SnapshotSessionTarget[] = [];
  readonly actors: Array<CoauthorActor | undefined> = [];

  async open(target: SnapshotSessionTarget, actor?: CoauthorActor): Promise<ProposeDocumentSession> {
    this.opened++;
    this.targets.push(target);
    this.actors.push(actor);
    this.workingCopy = null;

    return {
      instructions: 'Coauthor guide.',
      tools: {
        editDocument: tool({
          description: 'Edit the working copy.',
          inputSchema: z.object({ newHtml: z.string() }),
          execute: async ({ newHtml }) => {
            this.workingCopy = newHtml;
            return 'Accepted.';
          },
        }),
      },
      readEdits: async () => {
        if (this.readEditsError) {
          throw this.readEditsError;
        }
        return this.workingCopy;
      },
      close: async () => {
        this.closed++;
      },
    };
  }
}

test('POST /chat returns the working copy with the browser snapshot, and keeps HTML out of history', async t => {
  const model = new MockLanguageModelV4({
    doGenerate: [call('editDocument', { newHtml: editedHtml }), reply('I renamed the heading to Report.'), reply('The heading is Old.')],
  });
  const sessions = new FakeSnapshotSessions();
  const chat = new ProposeChatService(sessions, new PolicyChatAgent(model));
  const url = await startApp(t, chat);
  const post = (body: unknown) =>
    fetch(`${url}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  const response = await post(request);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.proposal, { snapshot: request.snapshot, modifiedHtml: editedHtml });
  assert.equal(data.assistantMsg, 'I renamed the heading to Report.');
  assert.deepEqual(sessions.targets[0].snapshot, request.snapshot, 'the session opens on the snapshot of the browser');
  assert.deepEqual(sessions.actors[0], { id: 'assistant-alex', name: "Alex Kim's assistant" });
  assert.equal(sessions.closed, 1, 'the session closes after the turn');

  const followup = await post({
    ...request,
    conversationId: data.conversationId,
    userMsg: 'What is the heading?',
    snapshot: { ...request.snapshot, version: 6, content: { main: '<h1 data-id="b">Old</h1>' } },
  });
  assert.equal((await followup.json()).proposal, null);

  const prompt = JSON.stringify(model.doGenerateCalls[2].prompt);
  assert.ok(prompt.includes('Rename the heading to Report.'));
  assert.ok(prompt.includes('Edits proposed to the person.'));
  assert.ok(!prompt.includes('</h1>'), 'no document HTML is replayed');
  assert.ok(!prompt.includes('tool-call'), 'tool exchanges are not persisted');
  assert.equal(sessions.opened, 2, 'every turn opens a session on the snapshot of that turn');
  assert.equal(sessions.closed, 2);

  const conversation = await (await fetch(`${url}/conversations/${data.conversationId}?user=alex`)).json();
  assert.equal(conversation.turns.length, 2);
  assert.equal((await post({ ...request, conversationId: 'unknown' })).status, 404);
  assert.equal((await post({ userId: 'alex', userMsg: 'Missing snapshot' })).status, 400);
  assert.equal((await post({ ...request, userId: 'nobody' })).status, 400);

  assert.equal((await (await fetch(`${url}/conversations?user=sam`)).json()).conversations.length, 0);
  assert.equal((await fetch(`${url}/conversations/${data.conversationId}?user=sam`)).status, 404);
  assert.equal((await post({ ...request, userId: 'sam', conversationId: data.conversationId })).status, 404);
});

test('the page gets its configuration, and the editor token of the person it names', async t => {
  const chat = new ProposeChatService(new FakeSnapshotSessions(), { run: async () => ({ text: '' }) });
  const url = await startApp(t, chat);

  assert.deepEqual(await (await fetch(`${url}/config`)).json(), pageConfig);
  assert.equal(await (await fetch(`${url}/token?user=sam`)).text(), 'token-of-sam');
  assert.equal((await fetch(`${url}/token?user=nobody`)).status, 400);
});

test('the decisions on the proposed changes are saved with the reply, for the person who got it', async t => {
  const sessions = new FakeSnapshotSessions();
  const chat = new ProposeChatService(sessions, {
    run: async () => {
      sessions.workingCopy = editedHtml;
      return { text: 'I renamed the heading.' };
    },
  });
  const url = await startApp(t, chat);
  const turn = await chat.sendMessage(request, alex);
  const put = (path: string, body: unknown) =>
    fetch(`${url}${path}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const reviewPath = `/conversations/${turn.conversationId}/turns/${turn.id}/review`;

  assert.equal((await put(`${reviewPath}?user=alex`, { states: ['accepted', 'rejected'] })).status, 204);
  const conversation = await (await fetch(`${url}/conversations/${turn.conversationId}?user=alex`)).json();
  assert.deepEqual(conversation.turns[0].reviewStates, ['accepted', 'rejected']);
  assert.equal((await put(`${reviewPath}?user=alex`, { states: ['applied'] })).status, 400);
  assert.equal((await put(`${reviewPath}?user=sam`, { states: ['rejected'] })).status, 404);
  assert.equal((await put(`/conversations/${turn.conversationId}/turns/unknown/review?user=alex`, { states: [] })).status, 404);
});

test('the agents of two people work at the same time, each on the snapshot of that person', async () => {
  const sessions = new FakeSnapshotSessions();
  let release!: () => void;
  const bothRunning = new Promise<void>(resolve => {
    release = resolve;
  });
  let running = 0;
  const chat = new ProposeChatService(sessions, {
    run: async () => {
      if (++running === 2) release();
      await bothRunning;
      return { text: 'Done.' };
    },
  });
  const samRequest = { ...request, userId: 'sam', snapshot: { ...request.snapshot, version: 6 } };

  const replies = await Promise.all([chat.sendMessage(request, alex), chat.sendMessage(samRequest, sam)]);

  assert.deepEqual(
    replies.map(r => r.assistantMsg),
    ['Done.', 'Done.'],
  );
  assert.deepEqual(
    sessions.actors.map(actor => actor?.id),
    ['assistant-alex', 'assistant-sam'],
  );
  assert.deepEqual(
    sessions.targets.map(target => target.snapshot.version),
    [5, 6],
  );
});

test('PolicyChatAgent gets its own tools, the Coauthor tools and the Coauthor guide, and no document content', async () => {
  const model = new MockLanguageModelV4({
    doGenerate: [call('lookupPolicyFacts', { topic: 'core-hours' }), reply('APAC core hours are 09:00–14:00 SGT.')],
  });
  const html = `<h2 data-id="a">Remote work policy</h2><p data-id="b">${'x'.repeat(500)}</p>`;
  const sessions = new FakeSnapshotSessions();
  const chat = new ProposeChatService(sessions, new PolicyChatAgent(model));

  const response = await chat.sendMessage({ ...request, snapshot: { ...request.snapshot, content: { main: html } } }, alex);

  assert.equal(response.assistantMsg, 'APAC core hours are 09:00–14:00 SGT.');
  const firstCall = model.doGenerateCalls[0];
  assert.deepEqual(firstCall.tools?.map(definition => definition.name).sort(), ['editDocument', 'lookupPolicyFacts']);
  const prompt = JSON.stringify(firstCall.prompt);
  assert.ok(prompt.includes('Coauthor guide.'));
  assert.ok(!prompt.includes('Remote work policy'), 'the document stays out of the prompt');
  assert.ok(!prompt.includes('x'.repeat(100)), 'the document stays out of the prompt');
  assert.ok(JSON.stringify(model.doGenerateCalls[1].prompt).includes('09:00–14:00 SGT'));
});

test('a turn with no edits has no proposal, and a failed agent or read still closes the session', async () => {
  const sessions = new FakeSnapshotSessions();
  const chat = new ProposeChatService(sessions, { run: async () => ({ text: 'The heading is Old.' }) });

  const response = await chat.sendMessage(request, alex);
  assert.equal(response.proposal, null);
  assert.equal(sessions.closed, 1);

  const failingAgent = new ProposeChatService(sessions, {
    run: async () => {
      throw new Error('Provider failure');
    },
  });
  await assert.rejects(failingAgent.sendMessage(request, alex), /Provider failure/);
  assert.equal(sessions.closed, 2);

  sessions.readEditsError = new Error('Working copy unavailable');
  const failedRead = await chat.sendMessage(request, alex);
  assert.equal(failedRead.proposal, null);
  assert.equal(failedRead.processingError, 'Reading the document edits failed.');
  assert.equal(sessions.closed, 3);
});

test('an empty answer cannot silently complete', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('')] });
  const agent = new PolicyChatAgent(model);
  const session = await new FakeSnapshotSessions().open({ snapshot: request.snapshot, collaborationData: request.collaborationData }, alex);

  await assert.rejects(agent.run(request.userMsg, [], session), /without an answer/);
});
