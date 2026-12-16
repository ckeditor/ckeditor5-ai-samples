import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { z } from 'zod';
import type { LiveDocumentSession, LiveSessionOptions } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { AGENTS, PolicyAgent } from '../src/agent.js';
import { CHANGE_NOTICE, DOCUMENTS, REGULATION } from '../src/documents.js';
import { PolicyJob, type PolicyJobConfig } from '../src/job.js';
import { createServerApp, USERS, type PageConfig } from '../src/server.js';
import { describeToolCall, JobEventStream } from '../src/steps.js';
import type { JobState } from '../src/types.js';

const pageConfig: PageConfig = {
  licenseKey: 'test-license-key',
  webSocketUrl: 'wss://test',
  bundleVersion: 'test-1',
  users: USERS,
  documents: DOCUMENTS.map(({ id, title, owner }) => ({ id, title, owner })),
  agents: AGENTS.map(({ id, name }) => ({ id, name })),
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

// Stands in for Coauthor: one session per agent and policy, with one write tool that answers as Coauthor does in
// suggest mode with `applyOn: 'everyWrite'`. `log` records the order in which the sessions open and close.
function createFakeCoauthor() {
  const log: string[] = [];
  const edits: Array<{ documentId: string; actor: string; oldString: string }> = [];
  const open = async ({ documentId = '', actor, mode }: LiveSessionOptions): Promise<LiveDocumentSession> => {
    assert.equal(mode, 'suggest', 'every agent works in suggest mode');
    log.push(`open ${documentId} ${actor.id}`);

    return {
      instructions: 'Coauthor guide.',
      tools: {
        editDocument: tool({
          description: 'Edit the document.',
          inputSchema: z.object({ edits: z.array(z.object({ oldString: z.string(), newString: z.string() })) }),
          execute: async input => {
            edits.push(...input.edits.map(edit => ({ documentId, actor: actor.id, oldString: edit.oldString })));
            return `The write reached the document as ${input.edits.length * 2} suggestions.`;
          },
        }),
      },
      readWorkingCopy: async () => ({ html: '', workingCopyVersion: 0 }),
      apply: async () => { throw new Error('the job never applies: Coauthor writes each edit at once'); },
      close: async () => { log.push(`close ${documentId} ${actor.id}`); },
    };
  };

  return { log, edits, sessions: { open } };
}

// A job with the fake Coauthor, an agent that `agent` stands in for, and a record of the changes of the run.
function jobWith(
  run: PolicyJobConfig['agent']['run'],
  overrides: Partial<PolicyJobConfig> = {},
  startsFresh = false,
) {
  const coauthor = createFakeCoauthor();
  const changes: JobState[] = [];
  let resets = 0;
  const job = new PolicyJob({
    documents: DOCUMENTS,
    agents: AGENTS,
    store: { reset: async () => { resets++; } },
    sessions: coauthor.sessions,
    agent: { run },
    startsFresh,
    onChange: state => changes.push(structuredClone(state)),
    ...overrides,
  });

  return { job, coauthor, changes, resets: () => resets };
}

// The model of both agents: the first call edits, the call after the tool result answers. The agents of the three
// policies run at the same time, so the answer depends on the conversation, not on the order of the calls.
function fakeModel() {
  return new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      const system = JSON.stringify(prompt.filter(message => message.role === 'system'));
      const policyBot = system.includes('You are Policy bot');

      if (!prompt.some(message => message.role === 'tool')) {
        return call('editDocument', { edits: [{ oldString: policyBot ? 'by e-mail' : 'urgent messages', newString: 'in writing' }] });
      }

      return reply(policyBot ? 'Added the written agreement.' : 'Fixed the right to disconnect.');
    },
  });
}

test('a run gives each policy to Policy bot, then to Compliance check, each in its own session as the agent', async () => {
  const { job, coauthor, changes, resets } = jobWith(async (agent, document, _session, onToolCall) => {
    assert.ok(onToolCall, 'the job records the steps of each agent');
    onToolCall({ toolCall: { toolName: 'readDocument', input: {} }, toolOutput: { type: 'tool-result', output: '<h2>…</h2>' } });

    if (agent.id === 'compliance-check' && document.id === 'equipment-policy') return { text: 'Complies, no changes needed.' };

    onToolCall({
      toolCall: { toolName: 'editDocument', input: { edits: [{}, {}] } },
      toolOutput: { type: 'tool-result', output: 'Written as 3 suggestions.' },
    });

    return { text: `${agent.name} is done.` };
  });

  await job.run();

  assert.equal(resets(), 1, 'the policies start from their first text');
  assert.equal(job.state.status, 'done');
  assert.equal(job.state.error, undefined);
  assert.equal(changes[0].status, 'preparing');
  assert.ok(changes.some(state => state.status === 'running'));

  for (const document of DOCUMENTS) {
    assert.deepEqual(coauthor.log.filter(line => line.includes(document.id)), [
      `open ${document.id} policy-bot`,
      `close ${document.id} policy-bot`,
      `open ${document.id} compliance-check`,
      `close ${document.id} compliance-check`,
    ], 'the next agent opens its session after the one before it closed');
  }

  const hybrid = job.state.documents['hybrid-work-policy']['policy-bot'];
  assert.equal(hybrid.status, 'done');
  assert.equal(hybrid.summary, 'Policy bot is done.');
  assert.equal(hybrid.suggestions, 3);
  assert.deepEqual(hybrid.steps.map(step => [step.text, step.tag]), [
    ['Opened the live document', 'suggestions only'],
    ['Read the document', undefined],
    ['Changed text', 'checked'],
  ]);
  assert.ok(hybrid.finishedAt);

  const quiet = job.state.documents['equipment-policy']['compliance-check'];
  assert.equal(quiet.suggestions, 0);
  assert.equal(quiet.summary, 'Complies, no changes needed.');
});

test('a failed agent stops only itself: its session closes, and the next agent still works on the policy', async () => {
  const { job, coauthor } = jobWith(async (agent, document) => {
    if (agent.id === 'policy-bot' && document.id === 'remote-work-agreement') throw new Error('Provider failure');
    return { text: 'Done.' };
  });

  await job.run();

  const failed = job.state.documents['remote-work-agreement']['policy-bot'];
  assert.equal(failed.status, 'error');
  assert.equal(failed.summary, 'Provider failure');
  assert.ok(coauthor.log.includes('close remote-work-agreement policy-bot'));
  assert.equal(job.state.documents['remote-work-agreement']['compliance-check'].status, 'done');
  assert.equal(job.state.status, 'done');
});

test('a run whose policies cannot be created fails, opens no session, and says why', async () => {
  const { job, coauthor } = jobWith(async () => ({ text: '' }), {
    store: { reset: async () => { throw new Error('Cloud Services refused'); } },
  });

  await job.run();

  assert.equal(job.state.status, 'failed');
  assert.equal(job.state.error, 'Cloud Services refused');
  assert.ok(job.state.finishedAt);
  assert.deepEqual(coauthor.log, []);
  assert.ok(!job.busy, 'a failed run can be started again');
});

test('after a fresh start, the first run uses the policies as they are, and every later run creates them again', async () => {
  const { job, resets } = jobWith(async () => ({ text: 'Done.' }), {}, true);

  await job.run();
  assert.equal(resets(), 0, 'a person who opened a policy before the first run stays connected');

  await job.run();
  assert.equal(resets(), 1);
});

// Runs the real AI SDK loop and HTTP server; only the model, Cloud Services and the Coauthor sessions are fakes.
test('POST /job/run runs both agents on every policy, and the page follows the run on /job/events', async t => {
  const model = fakeModel();
  const agent = new PolicyAgent(model);
  const events = new JobEventStream();
  // The run waits in its first step until the test asked for a second run.
  let letRunStart = () => {};
  const started = new Promise<void>(resolve => { letRunStart = resolve; });
  const { job, coauthor } = jobWith(
    (definition, document, session, onToolCall) => agent.run(definition, document, session, onToolCall),
    { onChange: state => events.emit(state), store: { reset: () => started } },
  );
  const server = createServer(createServerApp({ job, events, pageConfig, signEditorToken: async user => `token-of-${user.id}` }));
  t.after(() => server.close());
  const url = await listen(server);

  const connection = new AbortController();
  t.after(() => connection.abort());
  const eventStream = await fetch(`${url}/job/events`, { signal: connection.signal });
  assert.equal(eventStream.headers.get('content-type'), 'text/event-stream');
  const reader = eventStream.body!.pipeThrough(new TextDecoderStream()).getReader();
  const first = (await reader.read()).value ?? '';
  assert.equal(JSON.parse(first.replace(/^data: /, '')).status, 'idle', 'the page gets the run when it connects');

  const run = await fetch(`${url}/job/run`, { method: 'POST' });
  assert.equal(run.status, 202);
  assert.equal((await fetch(`${url}/job/run`, { method: 'POST' })).status, 409, 'one run at a time');
  letRunStart();

  // The page follows the run on `/job/events`: it gets each change until the run is done.
  const streamed: string[] = [];
  const deadline = Date.now() + 5000;
  let buffer = '';
  while (!streamed.includes('done')) {
    assert.ok(Date.now() < deadline, `the run did not finish in time, the page saw: ${streamed.join(', ')}`);
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const events = buffer.split('\n\n');
    buffer = events.pop()!;
    streamed.push(...events.map(event => (JSON.parse(event.replace(/^data: /, '')) as JobState).status));
  }
  assert.ok(streamed.includes('preparing') && streamed.includes('running') && streamed.includes('done'),
    `the page sees the run start and finish, it saw: ${[...new Set(streamed)].join(', ')}`);

  const state: JobState = await (await fetch(`${url}/job`)).json();
  assert.equal(state.status, 'done');

  for (const document of DOCUMENTS) {
    assert.equal(state.documents[document.id]['policy-bot'].summary, 'Added the written agreement.');
    assert.equal(state.documents[document.id]['compliance-check'].summary, 'Fixed the right to disconnect.');
    assert.equal(state.documents[document.id]['compliance-check'].suggestions, 2);
  }
  assert.equal(coauthor.edits.length, DOCUMENTS.length * AGENTS.length);
  assert.ok(coauthor.edits.every(edit => edit.oldString === (edit.actor === 'policy-bot' ? 'by e-mail' : 'urgent messages')),
    'each agent edits with its own prompt');
  assert.equal(coauthor.log.filter(line => line.startsWith('close')).length, DOCUMENTS.length * AGENTS.length);

  const config = await (await fetch(`${url}/config`)).json();
  assert.deepEqual(config.agents, [{ id: 'policy-bot', name: 'Policy bot' }, { id: 'compliance-check', name: 'Compliance check' }]);
  assert.ok(!JSON.stringify(config).includes('<h2>'), 'the page gets no policy HTML: it loads the policies from Cloud Services');

  assert.equal(await (await fetch(`${url}/token?user=alex`)).text(), 'token-of-alex');
  assert.equal((await fetch(`${url}/token?user=nobody`)).status, 400);
  assert.equal((await fetch(`${url}/token`)).status, 400);
});

test('each agent gets its own prompt, the Coauthor tools and guide, and the title of the policy, not its content', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('Complies, no changes needed.')] });
  const session = await createFakeCoauthor().sessions.open({ documentId: 'hybrid-work-policy', actor: AGENTS[1], mode: 'suggest' });

  const result = await new PolicyAgent(model).run(AGENTS[1], DOCUMENTS[0], session);

  assert.equal(result.text, 'Complies, no changes needed.');
  const firstCall = model.doGenerateCalls[0];
  assert.deepEqual(firstCall.tools?.map(definition => definition.name), ['editDocument']);
  const prompt = JSON.stringify(firstCall.prompt);
  assert.ok(prompt.includes('You are Compliance check'));
  assert.ok(prompt.includes(JSON.stringify(REGULATION).slice(1, -1)), 'Compliance check reads the full regulation');
  assert.ok(!prompt.includes('You are Policy bot'));
  assert.ok(prompt.includes('Coauthor guide.'));
  assert.ok(prompt.includes('The document is \\"Hybrid work policy\\"'));
  assert.ok(!prompt.includes('probation period'), 'the policy stays out of the prompt');

  assert.ok(AGENTS[0].instructions.includes(CHANGE_NOTICE), 'Policy bot works from the change notice');
  assert.ok(!AGENTS[0].instructions.includes('Right to disconnect'), 'the change notice misses the right to disconnect');
});

test('an agent that stops without an answer fails, so its cell does not say done', async () => {
  const model = new MockLanguageModelV4({ doGenerate: [reply('')] });
  const session = await createFakeCoauthor().sessions.open({ documentId: 'hybrid-work-policy', actor: AGENTS[0], mode: 'suggest' });

  await assert.rejects(new PolicyAgent(model).run(AGENTS[0], DOCUMENTS[0], session), /without an answer/);
});

test('a step says whether the check of the editor let a write through', () => {
  const checked = describeToolCall({
    toolCall: { toolName: 'replaceBlocks', input: { from: 'e3' } },
    toolOutput: { type: 'tool-result', output: { content: [{ type: 'text', text: 'Written as 2 suggestions.' }] } },
  });
  assert.deepEqual(checked, { step: { kind: 'edit', text: 'Replaced a block', tag: 'checked', call: 'MCP tool: replaceBlocks' }, suggestions: 2 });

  const otherWords = describeToolCall({ toolCall: { toolName: 'insertBlocks', input: {} }, toolOutput: { type: 'tool-result', output: 'Done.' } });
  assert.deepEqual([otherWords.step.tag, otherWords.suggestions], ['checked', 0], 'a write that Coauthor did not refuse is checked, whatever its words');

  const refused = describeToolCall({
    toolCall: { toolName: 'editDocument', input: { edits: [{}] } },
    toolOutput: { type: 'tool-result', output: { isError: true, content: [{ type: 'text', text: 'old-string-not-found' }] } },
  });
  assert.deepEqual([refused.step.text, refused.step.tag, refused.suggestions], ['Changed text', 'refused', 0]);

  const failed = describeToolCall({ toolCall: { toolName: 'insertBlocks', input: {} }, toolOutput: { type: 'tool-error', error: new Error('HTTP 500') } });
  assert.equal(failed.step.tag, 'refused');

  const search = describeToolCall({ toolCall: { toolName: 'searchDocument', input: { query: 'e-mail' } }, toolOutput: { type: 'tool-result', output: '' } });
  assert.deepEqual(search, { step: { kind: 'read', text: 'Searched for “e-mail”', call: 'MCP tool: searchDocument' }, suggestions: 0 });

  const ownTool = describeToolCall({ toolCall: { toolName: 'lookupPolicy', input: {} }, toolOutput: { type: 'tool-result', output: 'ok' } });
  assert.deepEqual(ownTool.step, { kind: 'read', text: 'Called lookupPolicy', call: 'MCP tool: lookupPolicy' }, 'a tool of your own is not a write');
});
