import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';
import type { DocumentSnapshot } from 'ckeditor5-ai-samples-shared/backend/snapshot';

type Range = { start: number; end: number };

/**
 * Coauthor keeps the snapshot's data IDs but does not pass its selection to the model.
 * Offsets refer to the original HTML. Re-serializing it could move the boundaries.
 */
export function selectionContext(snapshot: DocumentSnapshot) {
  const html = snapshot.content.main;
  const ranges = snapshot.selection.main?.filter(({ start, end }) => start < end);
  if (!ranges?.length) return null;

  const root = parseFragment(html, { sourceCodeLocationInfo: true });
  const ids = ranges.flatMap(range => selectedIds(root, range));

  return {
    html: ranges.map(({ start, end }) => html.slice(start, end)),
    blockIds: [...new Set(ids)],
  };
}

// A fully selected table can be addressed as a whole. Inside a cell, prefer its paragraph.
// Walk through implied elements such as <tbody>, which have no source location.
function selectedIds(node: DefaultTreeAdapterTypes.Node, range: Range): string[] {
  if (!('childNodes' in node)) return [];

  const location = node.sourceCodeLocation;
  if (location && (location.endOffset <= range.start || location.startOffset >= range.end)) return [];

  const id = 'attrs' in node && node.attrs.find(attr => attr.name === 'data-id')?.value;
  if (id && location && range.start <= location.startOffset && range.end >= location.endOffset) return [id];

  const inside = node.childNodes.flatMap(child => selectedIds(child, range));
  return inside.length || !id ? inside : [id];
}
