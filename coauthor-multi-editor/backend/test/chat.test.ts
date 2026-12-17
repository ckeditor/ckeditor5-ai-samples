import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { z } from 'zod';
import { EDITORS, type EditorId } from '../../editor/editors.js';
import { MultiEditorAgent } from '../src/agent.js';
import { MultiEditorChat } from '../src/chat.js';
import { SessionTracker, type CoauthorConnection, type ToolResult } from '../src/coauthor.js';
import { createServerApp } from '../src/server.js';
import type { ChatRequest, EditMode, EditorOutcome, User } from '../src/types.js';

const alex: User = { id: 'alex', name: 'Alex Kim' };
const sam: User = { id: 'sam', name: 'Sam Lee' };
const request: ChatRequest = { userId: 'alex', userMsg: 'Rename the heading of the report to Review.', mode: 'suggest' };
const pageConfig = { licenseKey: 'license', webSocketUrl: 'wss://example.test/ws', users: [alex, sam] };
const documentId = (editor: EditorId) => EDITORS.find(({ id }) => id === editor)!.documentId;
const sessionId = (number: number) => `00000000-0000-4000-8000-00000000000${number}`;
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

let toolCalls = 0;

const call = (toolName: string, input: object) => ({
  content: [{ type: 'tool-call' as const, toolCallId: `call-${++toolCalls}`, toolName, input: JSON.stringify(input) }],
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

async function startApp(t: test.TestContext, chat: MultiEditorChat) {
  const server = createServer(createServerApp(chat, pageConfig, async user => `token-of-${user.id}`));
  t.after(() => server.close());

  return listen(server);
}

function createFakeCoauthor({ failingEditor }: { failingEditor?: EditorId } = {}) {
  const state = {
    html: { summary: '<p>Old summary</p>', report: '<h2>Old</h2>', appendix: '<table></table>' } as Record<EditorId, string>,
    opened: [] as Array<{ documentId: string; mode: EditMode }>,
    connected: [] as string[],
    finished: 0,
    closed: 0,
  };

  const coauthor = {
    async connect(mode: EditMode, user: User): Promise<CoauthorConnection> {
      const written = new Set<string>();
      const tracker = new SessionTracker(EDITORS, mode, async input => {
        state.opened.push(input);

        return { content: [{ type: 'text', text: `A session is open. Pass '${sessionId(state.opened.length)}' as \`session\`.` }] };
      });
      const editorOf = (session: string) => Array.from(tracker.sessions).find(([, id]) => id === session)?.[0];

      state.connected.push(user.id);

      return {
        instructions: 'Coauthor guide.',
        tools: {
          openSession: tool({
            description: 'Open a session on a document.',
            inputSchema: z.object({ documentId: z.string(), mode: z.enum(['suggest', 'direct']).optional() }),
            execute: input => tracker.openSession(input),
          }),
          editDocument: tool({
            description: 'Edit the document of a session.',
            inputSchema: z.object({ session: z.string(), newHtml: z.string() }),
            execute: async ({ session, newHtml }) => {
              const editor = editorOf(session);

              if (!editor) {
                return 'There is no such session.';
              }

              state.html[editor] = newHtml;
              written.add(session);

              return 'Accepted.';
            },
          }),
        },
        finish: async () => {
          state.finished++;

          return Array.from(tracker.sessions, ([editor, session]): EditorOutcome =>
            editor === failingEditor
              ? { editor, edited: false, error: 'Applying the edits failed.' }
              : { editor, edited: written.has(session) },
          );
        },
        close: async () => {
          state.closed++;
        },
      };
    },
  };

  return { state, coauthor };
}

test('POST /chat lets the agent open a session per editor, says what happened in each, and keeps HTML out of history', async t => {
  const model = new MockLanguageModelV4({
    doGenerate: [
      call('openSession', { documentId: documentId('summary') }),
      call('openSession', { documentId: documentId('report'), mode: 'direct' }),
      call('editDocument', { session: sessionId(2), newHtml: '<h2>Review</h2>' }),
      reply('I renamed the heading of the report to Review.'),
      reply('The heading is Review.'),
    ],
  });
  const fake = createFakeCoauthor();
  const url = await startApp(t, new MultiEditorChat(fake.coauthor, new MultiEditorAgent(model)));
  const post = (body: unknown) =>
    fetch(`${url}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  const response = await post(request);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.assistantMsg, 'I renamed the heading of the report to Review.');
  assert.deepEqual(data.editors, [
    { editor: 'summary', edited: false },
    { editor: 'report', edited: true },
  ]);
  assert.equal(data.mode, 'suggest');
  assert.equal(fake.state.html.report, '<h2>Review</h2>');
  assert.equal(fake.state.html.summary, '<p>Old summary</p>');
  assert.deepEqual(
    fake.state.opened,
    [
      { documentId: documentId('summary'), mode: 'suggest' },
      { documentId: documentId('report'), mode: 'suggest' },
    ],
    'each session opens in the mode of the person, whatever the agent asks for',
  );
  assert.equal(fake.state.closed, 1, 'the sessions close after the turn');

  const followup = await post({ conversationId: data.conversationId, userId: 'alex', userMsg: 'What is the heading?', mode: 'direct' });
  assert.deepEqual((await followup.json()).editors, [], 'a turn that needs no document opens no session');
  assert.equal(fake.state.opened.length, 2);
  const prompt = JSON.stringify(model.doGenerateCalls[4].prompt);
  assert.ok(prompt.includes('Rename the heading of the report to Review.'));
  assert.ok(prompt.includes('Report: edits made in the document, as suggestions.'));
  assert.ok(!prompt.includes('</h2>'), 'no document HTML is replayed');
  assert.ok(!prompt.includes('tool-call'), 'tool exchanges are not persisted');
  assert.ok(!prompt.includes(sessionId(2)), 'no session is carried into the next turn');
  assert.equal(fake.state.closed, 2);

  const conversation = await (await fetch(`${url}/conversations/${data.conversationId}?user=alex`)).json();
  assert.equal(conversation.turns.length, 2);
  assert.equal((await post({ ...request, conversationId: 'unknown' })).status, 404);
  assert.equal((await post({ ...request, mode: 'propose' })).status, 400);
  assert.equal((await post({ ...request, focusedEditor: 'footer' })).status, 400);
  assert.equal((await post({ ...request, userId: 'nobody' })).status, 400);

  assert.equal((await (await fetch(`${url}/conversations?user=sam`)).json()).conversations.length, 0);
  assert.equal((await fetch(`${url}/conversations/${data.conversationId}?user=sam`)).status, 404);
  assert.equal((await post({ ...request, userId: 'sam', conversationId: data.conversationId })).status, 404);
});

test('SessionTracker keeps one session per editor, enforces mode, rejects unknown documents, and allows retry after error', async () => {
  const opened: Array<{ documentId: string; mode: EditMode }> = [];
  let fail = true;
  const tracker = new SessionTracker(EDITORS, 'direct', async (input): Promise<ToolResult> => {
    opened.push(input);

    if (input.documentId === documentId('appendix') && fail) {
      return { content: [{ type: 'text', text: 'Ask the person to open the document in the editor.' }], isError: true };
    }

    return { content: [{ type: 'text', text: `Pass '${sessionId(opened.length)}' as \`session\`.` }] };
  });

  const [first, second] = await Promise.all([
    tracker.openSession({ documentId: documentId('report') }),
    tracker.openSession({ documentId: documentId('report') }),
  ]);
  assert.equal(first, second);
  assert.equal(opened.length, 1);
  assert.deepEqual(opened[0], { documentId: documentId('report'), mode: 'direct' });

  await tracker.openSession({ documentId: documentId('summary') });
  assert.deepEqual(Array.from(tracker.sessions), [
    ['report', sessionId(1)],
    ['summary', sessionId(2)],
  ]);

  const unknown = await tracker.openSession({ documentId: 'payroll' });
  assert.equal(unknown.isError, true);
  assert.ok(unknown.content[0].text?.includes(documentId('summary')));
  assert.equal(opened.length, 2);

  assert.equal((await tracker.openSession({ documentId: documentId('appendix') })).isError, true);
  assert.equal(tracker.sessions.has('appendix'), false);
  fail = false;
  assert.equal((await tracker.openSession({ documentId: documentId('appendix') })).isError, undefined);
  assert.equal(tracker.sessions.get('appendix'), sessionId(4));
});

test('a failure in one editor does not hide the edits to another', async () => {
  const model = new MockLanguageModelV4({
    doGenerate: [
      call('openSession', { documentId: documentId('summary') }),
      call('openSession', { documentId: documentId('appendix') }),
      call('editDocument', { session: sessionId(1), newHtml: '<p>New summary</p>' }),
      call('editDocument', { session: sessionId(2), newHtml: '<table><tr><td>1</td></tr></table>' }),
      reply('I updated the summary and the appendix.'),
      reply('Yes.'),
    ],
  });
  const fake = createFakeCoauthor({ failingEditor: 'appendix' });
  const chat = new MultiEditorChat(fake.coauthor, new MultiEditorAgent(model));

  const response = await chat.sendMessage(request, alex);
  assert.deepEqual(response.editors, [
    { editor: 'summary', edited: true },
    { editor: 'appendix', edited: false, error: 'Applying the edits failed.' },
  ]);

  await chat.sendMessage({ ...request, conversationId: response.conversationId, userMsg: 'Did it work?' }, alex);
  const prompt = JSON.stringify(model.doGenerateCalls[5].prompt);
  assert.ok(prompt.includes('Summary: edits made in the document, as suggestions. Data appendix: Applying the edits failed.'));
});

test('the page gets its configuration, and the editor token of the person it names', async t => {
  const url = await startApp(t, new MultiEditorChat(createFakeCoauthor().coauthor, { run: async () => ({ text: '' }) }));

  assert.deepEqual(await (await fetch(`${url}/config`)).json(), pageConfig);
  assert.equal(await (await fetch(`${url}/token?user=sam`)).text(), 'token-of-sam');
  assert.equal((await fetch(`${url}/token?user=nobody`)).status, 400);
});

test("the agents of two people work at the same time, each as that person's assistant", async () => {
  const fake = createFakeCoauthor();
  let release!: () => void;
  const bothRunning = new Promise<void>(resolve => {
    release = resolve;
  });
  let running = 0;
  const chat = new MultiEditorChat(fake.coauthor, {
    async run() {
      if (++running === 2) {
        release();
      }

      await bothRunning;

      return { text: 'Done.' };
    },
  });

  const replies = await Promise.all([chat.sendMessage(request, alex), chat.sendMessage({ ...request, userId: 'sam' }, sam)]);

  assert.deepEqual(
    replies.map(r => r.assistantMsg),
    ['Done.', 'Done.'],
  );
  assert.deepEqual(fake.state.connected, ['alex', 'sam']);
});

test('MultiEditorAgent gets the Coauthor tools, guide, editor list, focused hint, and no document content', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('Which document do you mean?')] });
  const fake = createFakeCoauthor();
  const agent = new MultiEditorAgent(model);

  const result = await agent.run({ ...request, focusedEditor: 'appendix' }, [], await fake.coauthor.connect('suggest', alex));

  assert.equal(result.text, 'Which document do you mean?');
  const firstCall = model.doGenerateCalls[0];
  assert.deepEqual(firstCall.tools?.map(definition => definition.name).sort(), ['editDocument', 'openSession']);
  const prompt = JSON.stringify(firstCall.prompt);
  assert.ok(prompt.includes('Coauthor guide.'));

  for (const editor of EDITORS) {
    assert.ok(prompt.includes(editor.documentId), 'the agent knows the document of each editor');
  }

  assert.ok(prompt.includes('The person worked last in the editor \\"Data appendix\\".'));
  assert.ok(!prompt.includes('Old summary'), 'the documents stay out of the prompt');
  assert.equal(fake.state.opened.length, 0, 'no session opens until the agent asks for one');
});

test('a failed agent applies nothing, and still closes the sessions', async () => {
  const fake = createFakeCoauthor();
  const failing = new MultiEditorChat(fake.coauthor, {
    async run() {
      throw new Error('Provider failure');
    },
  });

  await assert.rejects(failing.sendMessage(request, alex), /Provider failure/);
  assert.equal(fake.state.finished, 0);
  assert.equal(fake.state.closed, 1);
});

test('an empty answer cannot silently complete', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('')] });
  const agent = new MultiEditorAgent(model);

  await assert.rejects(agent.run(request, [], await createFakeCoauthor().coauthor.connect('suggest', alex)), /without an answer/);
});
