import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import type { SnapshotDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { z } from 'zod';
import { startCheckService } from '../../check-service/server.js';
import type { Checklist } from '../../checklist/types.js';
import { ChecklistReviewAgent } from '../src/agent.js';
import { CheckServiceClient } from '../src/check-service.js';
import { DocumentReviewer } from '../src/review.js';
import { createReviewApp } from '../src/server.js';
import type { ReviewEvent, ReviewRequest } from '../src/types.js';

const checklist = JSON.parse(readFileSync(new URL('../../checklist/checklist.json', import.meta.url), 'utf8')) as Checklist;
const paymentText = 'The Customer shall pay each undisputed invoice within ninety (90) days of receipt.';
const snapshotHtml =
  '<h2 data-id="t">Agreement</h2>' +
  '<h3 data-id="scope">Scope of services</h3><p data-id="s1">The Supplier provides hosting services.</p>' +
  `<h3 data-id="pay">Fees and payment</h3><p data-id="p1">${paymentText}</p>` +
  '<h3 data-id="dp">Data protection</h3><p data-id="d1">Only on the documented instructions of the Customer.</p>' +
  '<h3 data-id="law">Governing law</h3><p data-id="g1">The laws of England and Wales.</p>';
const request: ReviewRequest = {
  snapshot: { channelId: 'd', sessionId: 's', version: 5, content: { main: snapshotHtml }, selection: {}, editorConfig: {} },
  collaborationData: { commentThreads: [], suggestions: [] },
};
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
const call = (toolName: string, input: object) => ({
  content: [
    { type: 'tool-call' as const, toolCallId: `${toolName}-${JSON.stringify(input).length}`, toolName, input: JSON.stringify(input) },
  ],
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
  if (!server.listening) {
    server.listen(0, '127.0.0.1');
  }

  if (!server.address()) {
    await once(server, 'listening');
  }

  const address = server.address();

  assert.ok(address && typeof address !== 'string');

  return `http://127.0.0.1:${address.port}`;
}

function createFakeSessions() {
  const state = { workingCopy: snapshotHtml, version: 0, closed: 0 };
  const session: SnapshotDocumentSession = {
    instructions: 'Coauthor guide.',
    tools: {
      editDocument: tool({
        description: 'Replace text in the working copy.',
        inputSchema: z.object({ oldString: z.string(), newString: z.string() }),
        execute: async ({ oldString, newString }) => {
          state.workingCopy = state.workingCopy.replace(oldString, newString);
          state.version++;

          return 'Accepted.';
        },
      }),
    },
    readWorkingCopy: async () => ({ html: state.workingCopy, workingCopyVersion: state.version }),
    readEdits: async () => (state.version > 0 ? state.workingCopy : null),
    close: async () => {
      state.closed++;
    },
  };

  return { state, sessions: { open: async () => session } };
}

type StepResult = ReturnType<typeof call> | ReturnType<typeof reply>;
type Step = StepResult | Error | ((signal?: AbortSignal) => Promise<StepResult>);

async function setUp(t: test.TestContext, steps: Step[]) {
  const checkServer = startCheckService(0);
  const model = new MockLanguageModelV4({
    doGenerate: async ({ abortSignal }) => {
      const step = steps.shift()!;

      if (typeof step === 'function') {
        return await step(abortSignal);
      }

      if (step instanceof Error) {
        throw step;
      }

      return step;
    },
  });
  const fake = createFakeSessions();
  const checkService = new CheckServiceClient(`${await listen(checkServer)}/mcp`);
  const agent = new ChecklistReviewAgent(model, checklist);
  const reviewer = new DocumentReviewer({ checklist, sessions: fake.sessions, checkService, agent });
  const rules = checklist.checks.map(({ id, title, rule }) => ({ id, title, text: rule.text }));
  const server = createServer(createReviewApp(reviewer, { licenseKey: 'test-license-key', checklistName: checklist.name, rules }));

  t.after(() => {
    server.close();
    checkServer.close();
  });

  const url = await listen(server);
  const post = async (): Promise<ReviewEvent[]> => {
    const response = await fetch(`${url}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    assert.equal(response.headers.get('content-type'), 'text/event-stream');

    return (await response.text())
      .split('\n\n')
      .filter(Boolean)
      .map(event => JSON.parse(event.slice(6)));
  };

  return { fake, model, post, reviewer, url };
}

test('a review streams one finding per reported check, skips edits outside the checklist, and isolates each change', async t => {
  const breach = '<h3>Breach notification</h3><p>The Supplier shall notify the Customer within forty-eight (48) hours.</p>';
  const { fake, model, post } = await setUp(t, [
    call('editDocument', { oldString: 'hosting services', newString: 'managed hosting services' }),
    call('runCheck', { checkId: 'payment-terms', sectionText: paymentText }),
    call('editDocument', { oldString: 'ninety (90) days', newString: 'thirty (30) days' }),
    call('reportFinding', { checkId: 'payment-terms', rationale: 'The clause gives 90 days. I changed it to 30.' }),
    call('runCheck', { checkId: 'governing-law', sectionText: 'The laws of England and Wales.' }),
    call('editDocument', { oldString: 'The laws of', newString: 'Only the laws of' }),
    call('reportFinding', { checkId: 'governing-law', rationale: 'The clause names England and Wales.' }),
    call('runCheck', { checkId: 'breach-notification', sectionText: '' }),
    call('editDocument', { oldString: '<h3 data-id="law">', newString: `${breach}<h3 data-id="law">` }),
    call('reportFinding', { checkId: 'breach-notification', rationale: 'The agreement has no such clause. I added one.' }),
    call('reportFinding', { checkId: 'data-protection', rationale: 'It is fine.' }),
    reply('The review is done.'),
  ]);

  const events = await post();
  const findings = events.flatMap(event => (event.type === 'finding' ? [event.finding] : []));

  assert.deepEqual(
    events.map(event => event.type),
    ['started', 'checking', 'finding', 'checking', 'finding', 'checking', 'finding', 'done'],
  );
  assert.deepEqual(events[0].type === 'started' && events[0].checks.filter(check => check.heading === null), [
    { id: 'liability-cap', title: 'Limitation of liability', heading: null, anchor: null },
    { id: 'confidentiality', title: 'Confidentiality', heading: null, anchor: null },
    { id: 'breach-notification', title: 'Breach notification', heading: null, anchor: 'Data protection' },
    { id: 'termination', title: 'Termination for convenience', heading: null, anchor: null },
  ]);

  const [payment, law, missing] = findings;

  assert.deepEqual(
    { ...payment, sources: payment.sources.map(source => source.url) },
    {
      checkId: 'payment-terms',
      title: 'Payment terms',
      verdict: 'deviation',
      severity: 'red',
      rule: checklist.checks[0].rule,
      rationale: 'The clause gives 90 days. I changed it to 30.',
      sources: ['https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32011L0007'],
      change: {
        html: snapshotHtml.replace('ninety (90) days', 'thirty (30) days'),
        before: paymentText,
        after: paymentText.replace('ninety (90) days', 'thirty (30) days'),
      },
    },
  );
  assert.ok(!payment.change?.html.includes('managed hosting services'), 'edits outside the checklist are skipped');
  assert.deepEqual([law.verdict, law.severity, law.change], ['aligned', 'green', null]);
  assert.equal(missing.verdict, 'missing');
  assert.equal(missing.change?.html, snapshotHtml.replace('<h3 data-id="law">', `${breach}<h3 data-id="law">`));
  assert.deepEqual(events.at(-1), {
    type: 'done',
    notChecked: ['liability-cap', 'confidentiality', 'data-protection', 'termination'],
  });
  assert.equal(fake.state.closed, 1);

  const firstCall = model.doGenerateCalls[0];

  assert.deepEqual(firstCall.tools?.map(definition => definition.name).sort(), ['editDocument', 'reportFinding', 'runCheck']);
  const prompt = JSON.stringify(firstCall.prompt);

  assert.ok(prompt.includes('Coauthor guide.'));
  assert.ok(prompt.includes('insert it after \\"Data protection\\"'));
  assert.ok(!prompt.includes('England and Wales'));
});

test('a run that fails keeps reported findings, closes the session, and validates HTTP routes', async t => {
  const { fake, post, url } = await setUp(t, [
    call('runCheck', { checkId: 'governing-law', sectionText: 'The laws of England and Wales.' }),
    call('reportFinding', { checkId: 'governing-law', rationale: 'The clause names England and Wales.' }),
    new Error('Provider failure'),
  ]);

  const events = await post();
  const done = events.at(-1);

  assert.deepEqual(
    events.map(event => event.type),
    ['started', 'checking', 'finding', 'done'],
  );
  assert.ok(done?.type === 'done' && done.error?.includes('Provider failure'));
  assert.equal(done.notChecked.length, checklist.checks.length - 1);
  assert.equal(fake.state.closed, 1);

  const config = await fetch(`${url}/config`);
  const rulesPage = await fetch(`${url}/rules`);
  const invalid = await fetch(`${url}/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });

  assert.equal(config.status, 200);
  assert.equal(((await config.json()) as { licenseKey: string }).licenseKey, 'test-license-key');
  assert.equal(rulesPage.status, 200);
  assert.match(await rulesPage.text(), /Supplier agreements playbook/);
  assert.equal(invalid.status, 400);
});

test('cancelling a review aborts the agent and closes the session without an error', async t => {
  const controller = new AbortController();
  const { fake, reviewer } = await setUp(t, [
    signal =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
        controller.abort();
      }),
  ]);
  const events: ReviewEvent[] = [];

  await reviewer.run(request, event => events.push(event), controller.signal);

  const done = events.at(-1);

  assert.equal(done?.type, 'done');
  assert.equal(done.error, undefined);
  assert.equal(done.notChecked.length, checklist.checks.length);
  assert.equal(fake.state.closed, 1);
});

test('the agent instructions come from the checklist alone, so another checklist needs no change in the code', () => {
  const styleGuide: Checklist = {
    name: 'Release notes style guide',
    version: '1',
    subject: 'the release notes of a product',
    guidance: 'Write in the present tense.',
    checks: [
      {
        id: 'summary',
        title: 'Summary',
        headings: ['summary'],
        rule: { id: 'S1', text: 'The summary is one paragraph.' },
        preferredWording: '',
        test: { type: 'contains', phrases: [], otherwise: 'yellow' },
      },
      {
        id: 'upgrade',
        title: 'Upgrade notes',
        headings: ['upgrade'],
        rule: { id: 'S2', text: 'The notes say how to upgrade.' },
        preferredWording: '',
        test: { type: 'contains', phrases: ['upgrade'], otherwise: 'red' },
        insertAfter: 'summary',
      },
    ],
  };
  const { instructions } = new ChecklistReviewAgent(new MockLanguageModelV4({}), styleGuide);

  assert.match(instructions, /^You review the release notes of a product against the checklist "Release notes style guide"\./);
  assert.match(instructions, /\n- Write in the present tense\.\n/);
  assert.match(instructions, /- upgrade: Upgrade notes \(rule S2\)\. If the document has no such section, insert it after "Summary"\./);
  assert.doesNotMatch(instructions, /agreement|playbook|clause|supplier/i);
});
