import assert from 'node:assert/strict';
import test from 'node:test';
import { selectionContext } from '../src/selection.js';
import { chatRequestSchema } from '../src/types.js';

const html = '<p data-id="lead">Budget &amp; <strong>timing</strong></p>'
  + '<ul data-id="list"><li data-id="a">Plan</li><li data-id="b">Deliver</li></ul>'
  + '<table data-id="table"><tr><td><p data-id="cell">Scope</p></td></tr></table>';

function snapshot(...ranges: { start: number; end: number }[]) {
  return {
    channelId: 'd', sessionId: 's', version: 1, editorConfig: {},
    content: { main: html }, selection: { main: ranges },
  };
}

function range(text: string) {
  const start = html.indexOf(text);
  assert.ok(start >= 0);
  return { start, end: start + text.length };
}

test('no selection or just a caret leaves the chat unchanged', () => {
  assert.equal(selectionContext(snapshot()), null);
  assert.equal(selectionContext(snapshot({ start: 5, end: 5 })), null);
});

test('the prompt gets exact HTML slices and one ID per selected block', () => {
  const first = 'get &amp; <strong>tim';
  assert.deepEqual(selectionContext(snapshot(range(first), range('ing'), range('Plan'))), {
    html: [first, 'ing', 'Plan'], blockIds: ['lead', 'a'],
  });
});

test('a range crossing list items addresses both items', () => {
  const text = 'an</li><li data-id="b">Del';
  assert.deepEqual(selectionContext(snapshot(range(text))), { html: [text], blockIds: ['a', 'b'] });
});

test('a selection in a cell addresses its paragraph, selecting the table addresses the table', () => {
  assert.deepEqual(selectionContext(snapshot(range('Scope')))?.blockIds, ['cell']);
  assert.deepEqual(selectionContext(snapshot(range(html.slice(html.indexOf('<table')))))?.blockIds, ['table']);
});

test('bad offsets are rejected before opening a session', () => {
  const overlap = snapshot(range('Budget'), range('get'));
  assert.equal(chatRequestSchema.safeParse({ userMsg: 'Shorten this', snapshot: overlap }).success, false);
  for (const invalid of [{ start: -1, end: 2 }, { start: 9, end: 8 }, { start: 0, end: html.length + 1 }]) {
    assert.equal(chatRequestSchema.safeParse({ userMsg: 'Shorten this', snapshot: snapshot(invalid) }).success, false);
  }
});
