import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import type { Response } from 'express';
import { createStepStream } from '../backend/steps.js';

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
