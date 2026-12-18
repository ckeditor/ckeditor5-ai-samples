import assert from 'node:assert/strict';
import test from 'node:test';
import { SectionStore, type Section } from '../backend/section-store.js';

const section: Section = {
  id: 'summary', title: 'Summary', html: '<p>Old</p>', commentThreads: [], suggestions: [],
  updatedAt: '2026-09-30T08:00:00.000Z', updatedBy: 'marta',
};
const agent = { id: 'assistant', name: 'AI assistant' };

function setup() {
  const now = new Date('2026-11-23T10:00:00.000Z');

  return {
    store: new SectionStore([section], () => now),
  };
}

test('list and read return stored sections', () => {
  const { store } = setup();

  assert.deepEqual(store.list(), [section]);
  assert.equal(store.read('summary'), section);
  assert.equal(store.read('missing'), undefined);
});

test('write stores the document with the time and the person', () => {
  const { store } = setup();

  const written = store.write('summary', { html: '<p>New</p>', commentThreads: [], suggestions: [] }, agent);

  assert.deepEqual([written.html, written.updatedAt, written.updatedBy], ['<p>New</p>', '2026-11-23T10:00:00.000Z', 'assistant']);
  assert.equal(store.read('summary'), written);
});

test('write throws when the section does not exist', () => {
  const { store } = setup();

  assert.throws(
    () => store.write('missing', { html: '<p>New</p>', commentThreads: [], suggestions: [] }, agent),
    /There is no section missing/,
  );
});
