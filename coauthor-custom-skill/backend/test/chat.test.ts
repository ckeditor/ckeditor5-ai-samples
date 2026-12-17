import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import type { SnapshotSessionTarget } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { z } from 'zod';
import { CatalogChatAgent } from '../src/agent.js';
import { CatalogChatService, type ProposeDocumentSession, type SnapshotSessionOpener } from '../src/chat.js';
import { createServerApp } from '../src/server.js';
import type { ChatRequest } from '../src/types.js';

const card = '<div class="product-card" data-sku="NW-1001" data-name="Trail backpack 30 L" data-price="€89" data-variant="featured"></div>';
const request: ChatRequest = {
  userMsg: 'Add a card for the lightest backpack.',
  snapshot: {
    channelId: 'coauthor-custom-skill',
    sessionId: 's',
    version: 1,
    content: { main: '<h3 data-id="a">Hiking</h3>' },
    selection: {},
    editorConfig: { productCard: { variants: ['default', 'featured'] } },
  },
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

class FakeSnapshotSessions implements SnapshotSessionOpener {
  workingCopy: string | null = null;
  targets: SnapshotSessionTarget[] = [];
  closed = 0;

  async open(target: SnapshotSessionTarget): Promise<ProposeDocumentSession> {
    this.targets.push(target);
    this.workingCopy = null;

    return {
      instructions: 'Coauthor guide.',
      tools: {
        insertBlocks: tool({
          description: 'Insert blocks into the working copy.',
          inputSchema: z.object({ html: z.string() }),
          execute: async ({ html }) => {
            this.workingCopy = `<h3 data-id="a">Hiking</h3>${html}`;
            return 'Accepted.';
          },
        }),
      },
      readEdits: async () => this.workingCopy,
      close: async () => {
        this.closed++;
      },
    };
  }
}

test('the agent looks up the product, writes the card, and the browser gets it as a proposal', async t => {
  const model = new MockLanguageModelV4({
    doGenerate: [call('lookupProducts', { category: 'hiking' }), call('insertBlocks', { html: card }), reply('I added a card.')],
  });
  const sessions = new FakeSnapshotSessions();
  const server = createServer(createServerApp(new CatalogChatService(sessions, new CatalogChatAgent(model)), { licenseKey: 'key' }));
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const response = await fetch(`http://127.0.0.1:${address.port}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });

  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.proposal, { snapshot: request.snapshot, modifiedHtml: `<h3 data-id="a">Hiking</h3>${card}` });
  assert.equal(data.assistantMsg, 'I added a card.');
  assert.deepEqual(sessions.targets[0].snapshot.editorConfig, { productCard: { variants: ['default', 'featured'] } });
  assert.equal(sessions.closed, 1);

  assert.deepEqual(model.doGenerateCalls[0].tools?.map(definition => definition.name).sort(), ['insertBlocks', 'lookupProducts']);
  assert.ok(JSON.stringify(model.doGenerateCalls[0].prompt).includes('Coauthor guide.'));
  assert.ok(JSON.stringify(model.doGenerateCalls[1].prompt).includes('NW-1001'));
});

test('a turn with no edits has no proposal, and a failed agent still closes the session', async () => {
  const sessions = new FakeSnapshotSessions();
  const answering = new CatalogChatService(sessions, { run: async () => ({ text: 'The guide has one card.' }) });

  assert.equal((await answering.sendMessage(request)).proposal, null);

  const failing = new CatalogChatService(sessions, {
    run: async () => {
      throw new Error('Provider failure');
    },
  });

  await assert.rejects(failing.sendMessage(request), /Provider failure/);
  assert.equal(sessions.closed, 2);
});
