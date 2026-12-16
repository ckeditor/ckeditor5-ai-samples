import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import type { Response } from 'express';
import { createStepStream, readCoauthorToolCall } from '../backend/steps.js';

// A response that keeps what the stream writes, and closes like a browser that leaves the page.
function fakeResponse() {
  const written: string[] = [];
  const response = Object.assign(new EventEmitter(), {
    writeHead: () => response,
    write: (chunk: string) => written.push(chunk),
  });

  return { response: response as unknown as Response, written, close: () => response.emit('close') };
}

test('a step reaches every open page of the person, and no page of another person', () => {
  const steps = createStepStream();
  const first = fakeResponse();
  const second = fakeResponse();
  const other = fakeResponse();

  steps.subscribe('finn', first.response);
  steps.subscribe('finn', second.response);
  steps.subscribe('leo', other.response);
  steps.emit('finn', { kind: 'edit', text: 'Edited text', tag: 'checked' });

  const event = 'data: {"kind":"edit","text":"Edited text","tag":"checked"}\n\n';

  assert.deepEqual(first.written, [': connected\n\n', event]);
  assert.deepEqual(second.written, [': connected\n\n', event]);
  assert.deepEqual(other.written, [': connected\n\n']);
});

test('a page that closed gets no more steps', () => {
  const steps = createStepStream();
  const page = fakeResponse();

  steps.subscribe('finn', page.response);
  page.close();
  steps.emit('finn', { kind: 'done', text: 'No edits to the document' });

  assert.deepEqual(page.written, [': connected\n\n']);
});

test('a Coauthor tool call says whether it writes and whether it was refused', () => {
  const written = readCoauthorToolCall({
    toolCall: { toolName: 'replaceBlocks', input: { from: 'e3' } },
    toolOutput: { type: 'tool-result', output: { content: [{ type: 'text', text: 'Written as 2 suggestions.' }] } },
  });
  assert.deepEqual({ write: written.write, refused: written.refused, input: written.input }, { write: true, refused: false, input: { from: 'e3' } });
  assert.match(written.output, /as 2 suggestions/);

  const refused = readCoauthorToolCall({
    toolCall: { toolName: 'editDocument', input: {} },
    toolOutput: { type: 'tool-result', output: { isError: true, content: [{ type: 'text', text: 'old-string-not-found' }] } },
  });
  assert.equal(refused.refused, true);

  const notAccepted = readCoauthorToolCall({ toolCall: { toolName: 'insertBlocks', input: null }, toolOutput: { type: 'tool-result', output: { accepted: false } } });
  assert.deepEqual({ refused: notAccepted.refused, input: notAccepted.input }, { refused: true, input: {} });

  const failed = readCoauthorToolCall({ toolCall: { toolName: 'moveBlocks', input: {} }, toolOutput: { type: 'tool-error', error: new Error('HTTP 500') } });
  assert.deepEqual({ refused: failed.refused, output: failed.output }, { refused: true, output: '' });

  const lookup = readCoauthorToolCall({ toolCall: { toolName: 'lookupPolicy', input: {} }, toolOutput: { type: 'tool-result', output: 'ok' } });
  assert.equal(lookup.write, false, 'a tool of your own is not a write');
});
