import type { Section } from '../src/sections.js';

// A small report with the shape of the real one: business owns two sections that are not next to each other, one
// section is read-only, one heading was added by hand and has no `id`, and a table cell holds an `h2`.
export const SECTIONS: Section[] = [
  { id: 'item-1', title: 'Item 1. Business', owner: 'business', readOnly: false },
  { id: 'item-1a', title: 'Item 1A. Risk Factors', owner: 'legal', readOnly: false },
  { id: 'item-2', title: 'Item 2. Properties', owner: 'business', readOnly: false },
  { id: 'item-4', title: 'Item 4. Mine Safety Disclosures', owner: 'compliance', readOnly: true },
  { id: 'item-7', title: 'Item 7. Discussion and Analysis', owner: 'finance', readOnly: false },
];

export const HEAD = '<h1 data-id="e0">Annual report</h1><p data-id="e1">Example notice.</p>';
export const ITEM_1 = '<h2 id="item-1" data-id="e2">Item 1. Business</h2><p data-id="e3">Business text.</p>';
export const ITEM_1A = '<h2 id="item-1a" data-id="e4">Item 1A. Risk Factors</h2><p data-id="e5">Risk text.</p>'
  + '<figure class="table" data-id="e6"><table><tbody><tr><td><h2 id="item-2">A heading in a cell</h2></td></tr></tbody></table></figure>';
export const ITEM_2 = '<h2 id="item-2" data-id="e7">Item 2. Properties</h2><p data-id="e8">Properties text.</p>';
export const ITEM_4 = '<h2 id="item-4" data-id="e9">Item 4. Mine Safety Disclosures</h2><p data-id="e10">Disclosure text.</p>';
export const BY_HAND = '<h2 data-id="e11">Added by hand</h2><p data-id="e12">Loose text.</p>';
export const ITEM_7 = '<h2 id="item-7" data-id="e13">Item 7. Discussion and Analysis</h2><p data-id="e14">Liquidity text.</p>';

export const FULL = HEAD + ITEM_1 + ITEM_1A + ITEM_2 + ITEM_4 + BY_HAND + ITEM_7;
