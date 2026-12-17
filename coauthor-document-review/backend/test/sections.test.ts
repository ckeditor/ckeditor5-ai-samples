import assert from 'node:assert/strict';
import test from 'node:test';
import { SectionSplitter } from '../src/sections.js';

const splitter = new SectionSplitter();
const snapshotHtml =
  '<h2 data-id="t">Agreement</h2><p data-id="i">Intro.</p>' +
  '<h3 data-id="pay">Fees and payment</h3><p data-id="p1">Pay within <strong>ninety (90) days</strong>.</p><p data-id="p2">Interest applies.</p>' +
  '<h3 data-id="dp">Data protection</h3><ul data-id="l"><li data-id="l1"><p data-id="l1p">Documented instructions.</p></li></ul>' +
  '<h3 data-id="law">Governing law</h3><p data-id="g1">England and Wales.</p>';
const snapshot = splitter.split(snapshotHtml);

test('SectionSplitter splits a document into the preamble and one section per heading', () => {
  assert.deepEqual(snapshot.preamble, ['<h2 data-id="t">Agreement</h2>', '<p data-id="i">Intro.</p>']);
  assert.deepEqual(
    snapshot.sections.map(({ id, heading, text }) => ({ id, heading, text })),
    [
      { id: 'pay', heading: 'Fees and payment', text: 'Pay within ninety (90) days.\nInterest applies.' },
      { id: 'dp', heading: 'Data protection', text: 'Documented instructions.' },
      { id: 'law', heading: 'Governing law', text: 'England and Wales.' },
    ],
  );
  assert.equal(splitter.find(snapshot.sections, ['payment'])?.id, 'pay');
  assert.equal(splitter.find(snapshot.sections, ['breach notification']), undefined);
});

test('SectionSplitter isolates the change of a single section from the working copy', () => {
  const baselineHtml = snapshotHtml.replace('<ul data-id="l">', '<ul data-id="l" class="x">');
  const workingHtml = baselineHtml.replace('ninety (90) days', 'thirty (30) days').replace('England and Wales', 'Scotland');
  const baseline = splitter.split(baselineHtml);
  const working = splitter.split(workingHtml);

  assert.deepEqual(splitter.sectionChange(snapshot, baseline, working, 'pay'), {
    html: snapshotHtml.replace('ninety (90) days', 'thirty (30) days'),
    before: 'Pay within ninety (90) days.\nInterest applies.',
    after: 'Pay within thirty (30) days.\nInterest applies.',
  });
  assert.equal(splitter.sectionChange(snapshot, baseline, working, 'dp'), null);
  assert.deepEqual(splitter.changedSections(baseline, working, new Set(['pay'])), ['Governing law']);
});

test('SectionSplitter places an added section after the section it follows in the working copy', () => {
  const added = '<h3>Breach notification</h3><p>Notify within forty-eight (48) hours.</p>';
  const working = splitter.split(snapshotHtml.replace('<h3 data-id="law">', `${added}<h3 data-id="law">`));

  assert.deepEqual(splitter.addedSection(snapshot, working, ['breach notification']), {
    html: snapshotHtml.replace('<h3 data-id="law">', `${added}<h3 data-id="law">`),
    before: '',
    after: 'Breach notification\nNotify within forty-eight (48) hours.',
  });
  assert.equal(splitter.addedSection(snapshot, snapshot, ['breach notification']), null);
});
