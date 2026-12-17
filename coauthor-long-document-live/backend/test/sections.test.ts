import assert from 'node:assert/strict';
import test from 'node:test';
import { SectionBoundaryChecker } from '../src/sections.js';
import { FULL, ITEM_1A, ITEM_4, SECTIONS } from './fixture.js';

const checker = new SectionBoundaryChecker(SECTIONS);
const legal = checker.editableSectionIds('legal');

test('a read-only section belongs to nobody, and a team gets only its own sections', () => {
  assert.deepEqual(checker.editableSectionIds('business'), ['item-1', 'item-2']);
  assert.deepEqual(checker.editableSectionIds('compliance'), []);
});

test('an edit in a section of the team passes, and names that section', () => {
  const edited = FULL.replace('<p data-id="e5">Risk text.</p>', '<p>Fewer risks.</p>');

  assert.deepEqual(checker.check(FULL, edited, legal), { ok: true, changedSectionIds: ['item-1a'] });
});

test('an h2 in a table cell does not start a section', () => {
  const edited = FULL.replace('A heading in a cell', 'Another heading in a cell');

  assert.deepEqual(checker.check(FULL, edited, legal), { ok: true, changedSectionIds: ['item-1a'] });
});

test('an edit in a section of another team fails, and names that section', () => {
  const edited = FULL.replace('Liquidity text.', 'Shorter liquidity.');
  const check = checker.check(FULL, edited, legal);

  assert.equal(check.ok, false);
  assert.deepEqual(!check.ok && check.touchedSectionIds, ['item-7']);
});

test('an edit in a read-only section fails, even next to an allowed edit', () => {
  const edited = FULL.replace('Risk text.', 'New risk.').replace('Disclosure text.', 'Changed disclosure.');
  const check = checker.check(FULL, edited, legal);

  assert.equal(check.ok, false);
  assert.deepEqual(!check.ok && check.touchedSectionIds, ['item-4']);
});

test('an edit before the first section fails', () => {
  const check = checker.check(FULL, FULL.replace('Example notice.', 'Other notice.'), legal);

  assert.equal(check.ok, false);
});

test('a removed or added section heading fails', () => {
  assert.equal(checker.check(FULL, FULL.replace(ITEM_4, ''), legal).ok, false);
  assert.equal(checker.check(FULL, FULL.replace(ITEM_1A, ITEM_1A + '<h2 id="new">New</h2>'), legal).ok, false);
});

test('editing the text of a section heading fails, even in an owned section', () => {
  const edited = FULL.replace('Item 1A. Risk Factors', 'Item 1A. Key Risks');
  const check = checker.check(FULL, edited, legal);

  assert.equal(check.ok, false);
  assert.deepEqual(!check.ok && check.touchedSectionIds, ['item-1a']);
});

test('a section whose heading repeats the id of an earlier heading belongs to nobody', () => {
  const copied = FULL + '<h2 id="item-1a" data-id="e20">Item 1A again</h2><p data-id="e21">Copied text.</p>';
  const check = checker.check(copied, copied.replace('Copied text.', 'Changed copy.'), legal);

  assert.equal(check.ok, false);
  assert.deepEqual(!check.ok && check.touchedSectionIds, ['(a section with no id)']);
  assert.equal(checker.sectionOfBlock(copied, 'e21'), null);

  assert.deepEqual(checker.check(copied, copied.replace('Risk text.', 'Fewer risks.'), legal), {
    ok: true,
    changedSectionIds: ['item-1a'],
  });
});

test('the section of a block is found by its data-id', () => {
  assert.equal(checker.sectionOfBlock(FULL, 'e14'), 'item-7');
  assert.equal(checker.sectionOfBlock(FULL, 'e1'), null);
  assert.equal(checker.sectionOfBlock(FULL, 'missing'), null);
});

test('shortTitle returns the prefix before the period for section ids and objects', () => {
  assert.equal(checker.shortTitle('item-7'), 'Item 7');
  assert.equal(checker.shortTitle(SECTIONS[1]), 'Item 1A');
  assert.equal(checker.shortTitle('(before the first section)'), '(before the first section)');
});
