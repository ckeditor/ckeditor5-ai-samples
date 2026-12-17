import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';

type Node = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;

const BLOCK_TAGS = new Set(['p', 'li', 'td', 'th', 'tr', 'div', 'blockquote', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

export type HtmlBlock = {
  readonly tagName: string | null;
  readonly start: number;
  readonly end: number;
  readonly html: string;
  readonly text: string;
  attr(name: string): string | null;
};

export type HtmlSection = {
  readonly heading: HtmlBlock | null;
  readonly start: number;
  readonly blocks: HtmlBlock[];
};

/**
 * Splits a top-level HTML fragment into sections started by `headingTag` (e.g. `'h2'` or `'h3'`).
 * Content before the first matching heading is returned as the leading section with `heading: null`.
 * Headings nested inside other blocks (such as table cells) do not start new sections.
 */
export class HtmlSectionSplitter {
  private readonly headingTag: string;

  constructor(headingTag: string) {
    this.headingTag = headingTag;
  }

  split(html: string): HtmlSection[] {
    const sections: HtmlSection[] = [{ heading: null, start: 0, blocks: [] }];
    const nodes = parseFragment(html, { sourceCodeLocationInfo: true }).childNodes;

    for (const node of nodes) {
      const location = node.sourceCodeLocation;

      if (!location) {
        continue;
      }

      const block = createBlock(node, html, location.startOffset, location.endOffset);

      if (block.tagName === this.headingTag) {
        sections.push({ heading: block, start: block.start, blocks: [block] });
      } else {
        sections.at(-1)!.blocks.push(block);
      }
    }

    return sections;
  }
}

function createBlock(node: Node, sourceHtml: string, start: number, end: number): HtmlBlock {
  const element = isElement(node) ? node : null;

  return {
    tagName: element?.tagName ?? null,
    start,
    end,
    html: sourceHtml.slice(start, end),
    text: textOf(node).replace(/\s+/g, ' ').trim(),
    attr: (name: string) => element?.attrs.find(attribute => attribute.name === name)?.value ?? null,
  };
}

function isElement(node: Node): node is Element {
  return 'tagName' in node;
}

function textOf(node: Node): string {
  if (node.nodeName === '#text') {
    return (node as DefaultTreeAdapterTypes.TextNode).value;
  }

  if (!('childNodes' in node)) {
    return '';
  }

  return node.childNodes.map(textOf).join('') + (BLOCK_TAGS.has(node.nodeName) ? ' ' : '');
}
