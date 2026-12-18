import assert from 'node:assert/strict';
import test from 'node:test';
import type { CallToolResult, McpTools, Tool } from 'ckeditor5-ai-samples-shared/backend/mcp-server';
import { SectionStore, type Section } from 'ckeditor5-ai-samples-shared/backend/section-store';
import type { EditorDocument } from 'ckeditor5-ai-samples-shared/backend/uploaded-document';
import type { CoauthorSessions } from '../src/coauthor.js';
import { FORWARDED_TOOLS, ForwardedTools } from '../src/forward.js';
import { ReportMcp } from '../src/mcp.js';
import { SectionTools } from '../src/tools.js';

const agent = { id: 'assistant', name: 'AI assistant' };
const section: Section = {
  id: 'summary',
  title: '1. Executive summary',
  html: '<p>Old</p>',
  commentThreads: [],
  suggestions: [{ id: 'old-suggestion', type: 'insertion', authorId: 'marta', createdAt: '2026-09-30T08:20:00.000Z' }],
  updatedAt: '2026-09-30T08:20:00.000Z',
  updatedBy: 'marta',
};

const SUGGESTIONS = [
  'Open suggestions: 2',
  '1. e6d7 by AI assistant (you), made in this session. Replacement: "three" → "two". In "Summary" [qftq], block [cypr].',
  '2. a1b2 by Marta. Insertion: "draft". In "Summary" [qftq], block [cypr].',
].join('\n');

function setup(edited: EditorDocument | null = null, { openFails = false, expiresInMs = 60_000 } = {}) {
  const calls: string[] = [];
  const store = new SectionStore([section, { ...section, id: 'scope', title: '2. Scope of the report' }]);
  let nextSession = 0;
  const sessions: Pick<CoauthorSessions, 'open' | 'apply' | 'close' | 'callTool'> = {
    async open({ id }) {
      calls.push(`open ${id}`);

      if (openFails) {
        throw new Error('The MCP server of Coauthor did not answer.');
      }

      nextSession += 1;

      return { id: `session-${id}-${nextSession}`, expiresAt: new Date(Date.now() + expiresInMs).toISOString() };
    },
    async apply(sessionId) {
      calls.push(`apply ${sessionId}`);

      return edited;
    },
    async close(sessionId) {
      calls.push(`close ${sessionId}`);
    },
    async callTool(sessionId, name) {
      calls.push(`${name} ${sessionId}`);

      return { content: [{ type: 'text', text: SUGGESTIONS }] };
    },
  };

  return {
    calls,
    store,
    tools: new SectionTools({ reportName: 'Report', store, sessions, agent, pageUrl: 'http://localhost:3000', cardHtml: '<p>card</p>' }),
  };
}

const text = (result: CallToolResult) => result.content.map(part => 'text' in part ? part.text : '').join('\n');

test('list_sections returns all sections of the report', async () => {
  const { tools } = setup();

  const listed = await tools.call('list_sections', {});

  assert.match(text(listed), /`summary`: 1\. Executive summary/);
  assert.match(text(listed), /`scope`: 2\. Scope of the report/);
});

test('open_section opens a Coauthor session and returns the session id', async () => {
  const { calls, tools } = setup();

  const opened = await tools.call('open_section', { sectionId: 'summary' });

  assert.equal((opened.structuredContent as any).session, 'session-summary-1');
  assert.deepEqual(calls, ['open summary']);
});

test('open_section returns an error when opening the Coauthor session fails', async () => {
  const { calls, tools } = setup(null, { openFails: true });

  const opened = await tools.call('open_section', { sectionId: 'summary' });

  assert.equal(opened.isError, true);
  assert.deepEqual(calls, ['open summary']);
});

test('open_section allows opening a section again without blocking', async () => {
  const { calls, tools } = setup();

  const first = await tools.call('open_section', { sectionId: 'summary' });
  const second = await tools.call('open_section', { sectionId: 'summary' });

  assert.equal(first.isError, undefined);
  assert.equal(second.isError, undefined);
  assert.equal((first.structuredContent as any).session, 'session-summary-1');
  assert.equal((second.structuredContent as any).session, 'session-summary-2');
  assert.deepEqual(calls, ['open summary', 'open summary']);
});

test('save_section stores the document that Coauthor returns and closes the session', async () => {
  const edited: EditorDocument = {
    html: '<p>New</p>',
    commentThreads: [],
    suggestions: [...section.suggestions, { id: 'new-suggestion', type: 'insertion', authorId: agent.id, createdAt: '2026-11-23T10:00:00.000Z' }],
  };
  const { calls, store, tools } = setup(edited);

  await tools.call('open_section', { sectionId: 'summary' });
  const saved = await tools.call('save_section', { session: 'session-summary-1' });

  assert.equal(saved.isError, undefined);
  assert.equal(store.read('summary')?.html, '<p>New</p>');
  assert.equal(store.read('summary')?.updatedBy, agent.id);
  assert.deepEqual(calls, ['open summary', 'apply session-summary-1', 'readSuggestions session-summary-1', 'close session-summary-1']);
});

test('save_section answers with the data of the review card, from the suggestions of the session', async () => {
  const { tools } = setup({ html: '<p>New</p>', commentThreads: [], suggestions: [] });

  await tools.call('open_section', { sectionId: 'summary' });
  const saved = await tools.call('save_section', { session: 'session-summary-1' });

  assert.deepEqual(saved.structuredContent, {
    reportName: 'Report',
    title: '1. Executive summary',
    url: 'http://localhost:3000/#summary',
    actor: 'AI assistant',
    total: 2,
    mine: 1,
    changes: [
      { kind: 'Replacement', author: 'AI assistant', mine: true, removed: 'three', added: 'two' },
      { kind: 'Insertion', author: 'Marta', mine: false, added: 'draft' },
    ],
  });
});

test('save_section shows the review card, which ReportMcp serves as a resource', () => {
  const { tools } = setup();
  const mcp = new ReportMcp(tools, { tools: [], call: async () => ({ content: [] }) });
  const saveSection = mcp.tools.find(tool => tool.name === 'save_section');

  assert.deepEqual(saveSection?._meta, { ui: { resourceUri: 'ui://report/review-card/v1' } });
  assert.equal(mcp.resources?.[0].uri, 'ui://report/review-card/v1');
  assert.equal(mcp.resources?.[0].text, '<p>card</p>');
});

test('save_section stores nothing when the agent made no edit', async () => {
  const { store, tools } = setup(null);

  await tools.call('open_section', { sectionId: 'summary' });
  const saved = await tools.call('save_section', { session: 'session-summary-1' });

  assert.equal(saved.isError, undefined);
  assert.equal(store.read('summary'), section);
});

test('save_section refuses an expired session and closes it', async () => {
  const { calls, tools } = setup(null, { expiresInMs: -1000 });

  await tools.call('open_section', { sectionId: 'summary' });
  const saved = await tools.call('save_section', { session: 'session-summary-1' });

  assert.equal(saved.isError, true);
  assert.match(text(saved), /Session `session-summary-1` expired/);
  assert.deepEqual(calls, ['open summary', 'close session-summary-1']);
});

test('discard_section closes the session without an apply', async () => {
  const { calls, store, tools } = setup();

  await tools.call('open_section', { sectionId: 'summary' });
  await tools.call('discard_section', { session: 'session-summary-1' });

  assert.equal(store.read('summary'), section);
  assert.deepEqual(calls, ['open summary', 'close session-summary-1']);
});

test('save_section refuses a session that open_section did not return', async () => {
  const { tools } = setup();

  const saved = await tools.call('save_section', { session: 'unknown' });

  assert.equal(saved.isError, true);
  assert.match(text(saved), /No open session `unknown`/);
});

test('ForwardedTools keeps only FORWARDED_TOOLS, adds session to each schema, and strips it when forwarding', async () => {
  const forwardedCalls: Array<{ sessionId: string; name: string; args: Record<string, unknown> }> = [];
  const offeredTools: Tool[] = [
    ...FORWARDED_TOOLS.map(name => ({
      name,
      description: `Tool ${name}`,
      inputSchema: { type: 'object' as const, properties: { query: { type: 'string' } } },
    })),
    { name: 'openSession', description: 'Internal tool', inputSchema: { type: 'object' } },
  ];
  const sessions: Pick<CoauthorSessions, 'discoverTools' | 'has' | 'callTool'> = {
    async discoverTools() {
      return { instructions: 'Editor instructions.', tools: offeredTools };
    },
    has: sessionId => sessionId === 'session-summary',
    async callTool(sessionId, name, args) {
      forwardedCalls.push({ sessionId, name, args });

      return { content: [{ type: 'text', text: 'ok' }] };
    },
  };

  const forwarded = await ForwardedTools.create(sessions, section);

  assert.deepEqual(forwarded.tools.map(tool => tool.name), FORWARDED_TOOLS);
  assert.equal(forwarded.instructions, 'Editor instructions.');
  assert.deepEqual(forwarded.tools[0].inputSchema.required, ['session']);

  const ok = await forwarded.call('searchDocument', { session: 'session-summary', query: 'margin' });
  const bad = await forwarded.call('searchDocument', { session: 'unknown', query: 'margin' });

  assert.equal(text(ok), 'ok');
  assert.equal(bad.isError, true);
  assert.deepEqual(forwardedCalls, [{ sessionId: 'session-summary', name: 'searchDocument', args: { query: 'margin' } }]);
});

test('ReportMcp lists its own tools before those of Coauthor, and sends each call to its owner', async () => {
  const { tools } = setup();
  const forwarded: string[] = [];
  const coauthor: McpTools = {
    instructions: 'How to edit a document.',
    tools: [{ name: 'readDocument', description: 'Reads.', inputSchema: { type: 'object' } }],
    async call(name) {
      forwarded.push(name);

      return { content: [{ type: 'text', text: 'the working copy' }] };
    },
  };
  const mcp = new ReportMcp(tools, coauthor);

  const read = await mcp.call('readDocument', { session: 'session-summary' });
  const unknown = await mcp.call('apply', { session: 'session-summary' });

  assert.deepEqual(mcp.tools.map(tool => tool.name), ['list_sections', 'open_section', 'save_section', 'discard_section', 'readDocument']);
  assert.equal(mcp.instructions, 'How to edit a document.');
  assert.equal(text(read), 'the working copy');
  assert.equal(unknown.isError, true);
  assert.deepEqual(forwarded, ['readDocument']);
});
