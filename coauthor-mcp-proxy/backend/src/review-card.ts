import { RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import type { McpResource } from 'ckeditor5-ai-samples-shared/backend/mcp-server';

export const REVIEW_CARD_URI = 'ui://report/review-card/v1';

export type SuggestionChange = {
  kind: string;
  author: string;
  mine: boolean;
  removed?: string;
  added?: string;
  detail?: string;
};

export type ReviewCardData = {
  reportName: string;
  title: string;
  url: string;
  total: number;
  mine: number;
  actor: string;
  changes: SuggestionChange[];
};

export function reviewCardResource(html: string): McpResource {
  return { uri: REVIEW_CARD_URI, name: 'review-card', mimeType: RESOURCE_MIME_TYPE, text: html, _meta: { ui: { prefersBorder: true } } };
}

export function parseSuggestions(suggestions: string): SuggestionChange[] {
  const changes: SuggestionChange[] = [];

  for (const line of suggestions.split('\n')) {
    const match = line.match(/^\d+\. \S+ by (.+?)( \(you\)(?:, made in this session)?)?\. ([A-Z][^:]*): (.*?)\.(?: In "|$)/);

    if (!match) {
      continue;
    }

    const [, author, you, kind, detail] = match;
    const quoted = [...detail.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(part => part[1].trim());
    const change: SuggestionChange = { kind, author, mine: Boolean(you) };

    if (kind === 'Replacement') {
      [change.removed, change.added] = quoted;
    } else if (/insertion|added/i.test(kind)) {
      change.added = quoted[0];
    } else if (/deletion|removed/i.test(kind)) {
      change.removed = quoted[0];
    } else {
      change.detail = detail;
    }

    changes.push(change);
  }

  return changes;
}

export function reviewCardData(suggestions: string, card: Pick<ReviewCardData, 'reportName' | 'title' | 'url' | 'actor'>): ReviewCardData {
  const changes = parseSuggestions(suggestions);

  return { ...card, total: changes.length, mine: changes.filter(change => change.mine).length, changes };
}
