import assert from 'node:assert/strict';
import test from 'node:test';
import { HtmlSectionSplitter } from '../backend/html-sections.js';

test('splits preamble and top-level sections while ignoring headings inside tables', () => {
  const html = [
    '<p>Intro</p>',
    '<h2 id="s1">First section</h2>',
    '<p>Body one</p>',
    '<table><tr><td><h2 id="nested">Table heading</h2></td></tr></table>',
    '<h2 id="s2" data-id="b2">Second <strong>section</strong></h2>',
    '<ul><li>One</li><li>Two</li></ul>',
  ].join('');

  const sections = new HtmlSectionSplitter('h2').split(html);

  assert.equal(sections.length, 3);
  assert.equal(sections[0].heading, null);
  assert.equal(sections[0].blocks.map(block => block.html).join(''), '<p>Intro</p>');

  assert.equal(sections[1].heading?.attr('id'), 's1');
  assert.equal(sections[1].heading?.text, 'First section');
  assert.equal(sections[1].blocks.length, 3);

  assert.equal(sections[2].heading?.attr('data-id'), 'b2');
  assert.equal(sections[2].heading?.text, 'Second section');
  assert.equal(sections[2].blocks[1].text, 'One Two');
});

test('returns only an empty preamble for an empty fragment', () => {
  const sections = new HtmlSectionSplitter('h3').split('');

  assert.equal(sections.length, 1);
  assert.equal(sections[0].heading, null);
  assert.deepEqual(sections[0].blocks, []);
});
