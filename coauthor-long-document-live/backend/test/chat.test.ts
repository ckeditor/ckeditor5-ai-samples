import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import type { LiveDocumentSession, LiveSessionOptions } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { StepStream, type Step } from 'ckeditor5-ai-samples-shared/backend/steps';
import { z } from 'zod';
import { SectionScopedAgent, type AgentScope } from '../src/agent.js';
import { SectionChatService } from '../src/chat.js';
import { SectionBoundaryChecker } from '../src/sections.js';
import { createServerApp } from '../src/server.js';
import type { ChatRequest } from '../src/types.js';
import { USERS } from '../src/users.js';
import { FULL, ITEM_4, SECTIONS } from './fixture.js';

const checker = new SectionBoundaryChecker(SECTIONS);
const request: ChatRequest = { userId: 'finn', userMsg: 'Shorten the liquidity paragraph.' };
const pageConfig = {
  licenseKey: 'test-license-key',
  webSocketUrl: 'wss://test',
  bundleVersion: 'test-1',
  documentId: 'report',
  users: USERS,
};
const scope: AgentScope = {
  user: USERS[0],
  editable: SECTIONS.filter(section => section.id === 'item-7'),
  readOnly: SECTIONS.filter(section => section.id !== 'item-7'),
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

async function listen(server: Server): Promise<string> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();

  assert.ok(address && typeof address !== 'string');

  return `http://127.0.0.1:${address.port}`;
}

function createFakeSessions() {
  const state = { html: FULL, version: 0, opened: [] as LiveSessionOptions[], applied: 0, closed: 0 };
  const session: LiveDocumentSession = {
    instructions: 'Coauthor guide.',
    tools: {
      editDocument: tool({
        description: 'Edit the working copy.',
        inputSchema: z.object({ edits: z.array(z.object({ oldString: z.string(), newString: z.string(), inBlock: z.string() })) }),
        execute: async ({ edits }) => {
          for (const edit of edits) state.html = state.html.replace(edit.oldString, edit.newString);
          state.version++;

          return 'Accepted.';
        },
      }),
    },
    readWorkingCopy: async () => ({ html: state.html, workingCopyVersion: state.version }),
    apply: async () => {
      state.applied++;
    },
    close: async () => {
      state.closed++;
    },
  };

  return {
    state,
    sessions: {
      async open(options: LiveSessionOptions): Promise<LiveDocumentSession> {
        state.opened.push(options);
        state.html = FULL;
        state.version = 0;

        return session;
      },
    },
  };
}

function chatWith(runAgent: (fake: ReturnType<typeof createFakeSessions>) => Promise<{ text: string }>) {
  const fake = createFakeSessions();
  const recordedSteps: Step[] = [];
  const chat = new SectionChatService({
    sections: checker,
    sessions: fake.sessions,
    agent: { run: () => runAgent(fake) },
    steps: { emit: (_userId, step) => recordedSteps.push(step) },
  });

  return { fake, steps: recordedSteps, chat };
}

function editIn(fake: ReturnType<typeof createFakeSessions>, oldString: string, newString: string): void {
  fake.state.html = fake.state.html.replace(oldString, newString);
  fake.state.version++;
}

test('POST /chat runs the agent on the live report, applies edits as suggestions, and closes the session', async t => {
  const model = new MockLanguageModelV4({
    doGenerate: [
      call('editDocument', { edits: [{ oldString: 'Liquidity text.', newString: 'Short.', inBlock: 'e14' }] }),
      reply('I shortened the liquidity paragraph.'),
      reply('It says: Short.'),
    ],
  });
  const fake = createFakeSessions();
  const recordedSteps: Step[] = [];
  const stream = new StepStream();
  const chat = new SectionChatService({
    sections: checker,
    sessions: fake.sessions,
    agent: new SectionScopedAgent(model),
    steps: {
      emit(userId, step) {
        recordedSteps.push(step);
        stream.emit(userId, step);
      },
    },
  });
  const app = createServerApp({
    chat,
    steps: stream,
    pageConfig,
    signEditorToken: async user => `token-of-${user.id}`,
  });
  const server = createServer(app);

  t.after(() => server.close());
  const url = await listen(server);
  const post = (body: unknown) =>
    fetch(`${url}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  const controller = new AbortController();
  const sseResponse = await fetch(`${url}/steps?user=finn`, { signal: controller.signal });

  assert.equal(sseResponse.status, 200);
  assert.match(sseResponse.headers.get('content-type') ?? '', /text\/event-stream/);
  const reader = sseResponse.body!.getReader();
  const decoder = new TextDecoder();
  const initialChunk = await reader.read();

  assert.match(decoder.decode(initialChunk.value), /: connected/);

  const response = await post(request);

  assert.equal(response.status, 200);
  const data = await response.json();

  assert.equal(data.edited, true);
  assert.equal(data.assistantMsg, 'I shortened the liquidity paragraph.');
  assert.equal(fake.state.applied, 1);
  assert.equal(fake.state.closed, 1);
  assert.deepEqual(fake.state.opened[0], {
    actor: { id: 'assistant-finn', name: "Finn Carter's assistant" },
    mode: 'suggest',
  });
  assert.deepEqual(
    recordedSteps.map(step => step.text),
    ['Opened the live report', 'Edited text in Item 7', 'Checked the edits: only Item 7', 'Added the edits to the report as suggestions'],
  );

  let streamedText = '';

  while (!streamedText.includes('Added the edits to the report as suggestions')) {
    const chunk = await reader.read();

    streamedText += decoder.decode(chunk.value);
  }

  controller.abort();
  await reader.cancel().catch(() => {});

  const followup = await post({ ...request, conversationId: data.conversationId, userMsg: 'What does the paragraph say?' });

  assert.equal((await followup.json()).edited, false);
  const prompt = JSON.stringify(model.doGenerateCalls[2].prompt);

  assert.ok(prompt.includes('Shorten the liquidity paragraph.'));
  assert.ok(prompt.includes('Edits added to the report as suggestions.'));
  assert.ok(!prompt.includes('</h2>'));
  assert.ok(!prompt.includes('tool-call'));
  assert.equal(fake.state.closed, 2);

  assert.equal((await post({ ...request, conversationId: 'unknown' })).status, 404);
  assert.equal((await post({ ...request, userId: 'leo', conversationId: data.conversationId })).status, 404);
  assert.equal((await post({ ...request, userId: 'nobody' })).status, 400);
  assert.equal((await post({ userMsg: 'No person' })).status, 400);

  const config = await (await fetch(`${url}/config`)).json();

  assert.deepEqual(config, pageConfig);

  const token = await fetch(`${url}/token?user=leo`);

  assert.equal(await token.text(), 'token-of-leo');
  assert.equal((await fetch(`${url}/token?user=nobody`)).status, 400);
  assert.equal((await fetch(`${url}/steps?user=nobody`)).status, 400);
});

test('GET /me names the sections that the person can change, from the section map of the backend', async t => {
  const { chat } = chatWith(async () => ({ text: '' }));
  const server = createServer(
    createServerApp({
      chat,
      steps: new StepStream(),
      pageConfig,
      signEditorToken: async () => '',
    }),
  );

  t.after(() => server.close());
  const url = await listen(server);

  const me = await (await fetch(`${url}/me?user=ada`)).json();

  assert.deepEqual(me.user, { id: 'ada', name: 'Ada Brooks', team: 'business', role: 'Business lead' });
  assert.deepEqual(me.editableSectionIds, ['item-1', 'item-2']);
  assert.equal(me.sections.length, SECTIONS.length);
  assert.equal((await fetch(`${url}/me?user=nobody`)).status, 400);
  assert.equal((await fetch(`${url}/me`)).status, 400);
});

test('an edit in a section of another team is not applied, and the person is told whose section it is', async () => {
  const { fake, steps, chat } = chatWith(async fake => {
    editIn(fake, 'Liquidity text.', 'Short.');
    editIn(fake, 'Risk text.', 'Fewer risks.');

    return { text: 'I shortened both paragraphs.' };
  });

  const response = await chat.sendMessage(request);

  assert.equal(response.edited, false);
  assert.deepEqual(response.rejectedSections, ['Item 1A']);
  assert.equal(response.assistantMsg, 'I shortened both paragraphs.');
  assert.equal(fake.state.applied, 0);
  assert.equal(fake.state.closed, 1);
  assert.deepEqual(steps.at(-1), { kind: 'refusal', text: 'Rejected the edits: they change Item 1A', tag: 'not your section' });
});

test('an edit that removes a section heading is rejected without applying', async () => {
  const { fake, steps, chat } = chatWith(async fake => {
    editIn(fake, ITEM_4, '');

    return { text: 'I removed the disclosures section.' };
  });

  const response = await chat.sendMessage(request);

  assert.equal(response.edited, false);
  assert.ok(response.rejectedSections?.includes('Item 4'));
  assert.equal(fake.state.applied, 0);
  assert.equal(fake.state.closed, 1);
  assert.equal(steps.at(-1)?.kind, 'refusal');
});

test('a turn with no edits applies nothing, and a failed agent still closes the session', async () => {
  const quiet = chatWith(async () => ({ text: "That is the finance team's section." }));
  const response = await quiet.chat.sendMessage({ ...request, userId: 'leo' });

  assert.equal(response.edited, false);
  assert.equal(response.rejectedSections, undefined);
  assert.equal(quiet.fake.state.applied, 0);
  assert.equal(quiet.fake.state.closed, 1);
  assert.equal(quiet.steps.at(-1)?.text, 'No edits to the report');

  const failing = chatWith(async () => {
    throw new Error('Provider failure');
  });

  await assert.rejects(failing.chat.sendMessage(request), /Provider failure/);
  assert.equal(failing.fake.state.closed, 1);
});

test('the agent gets the Coauthor tools and guide, the sections of its team and of the others, and no document content', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('Item 1A is a section of the legal team.')] });
  const fake = createFakeSessions();
  const agent = new SectionScopedAgent(model);
  const session = await fake.sessions.open({ actor: { id: 'assistant-finn', name: "Finn Carter's assistant" } });

  const result = await agent.run(request, [], session, scope);

  assert.equal(result.text, 'Item 1A is a section of the legal team.');
  const firstCall = model.doGenerateCalls[0];

  assert.deepEqual(
    firstCall.tools?.map(definition => definition.name),
    ['editDocument'],
  );
  const prompt = JSON.stringify(firstCall.prompt);

  assert.ok(prompt.includes('Coauthor guide.'));
  assert.ok(prompt.includes('You work for Finn Carter of the finance team.'));
  assert.ok(prompt.includes('- Item 7. Discussion and Analysis'));
  assert.ok(prompt.includes('- Item 1A. Risk Factors (legal team)'));
  assert.ok(prompt.includes('- Item 4. Mine Safety Disclosures (read-only for everyone)'));
  assert.ok(!prompt.includes('Liquidity text.'));
});

test('an empty answer cannot silently complete', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('')] });
  const agent = new SectionScopedAgent(model);
  const session = await createFakeSessions().sessions.open({ actor: { id: 'assistant-finn', name: "Finn Carter's assistant" } });

  await assert.rejects(agent.run(request, [], session, scope), /without an answer/);
});
