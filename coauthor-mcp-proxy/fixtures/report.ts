import type { Person, Section } from 'ckeditor5-ai-samples-shared/backend/section-store';

export const REPORT_NAME = 'Northwind Distribution: annual business review, FY2025';

export const PERSON: Person = { id: 'sarah.bennett', name: 'Sarah Bennett' };

export const AGENT: Person = { id: 'assistant-sarah.bennett', name: 'AI assistant (Sarah Bennett)' };

export const USERS: readonly Person[] = [
  PERSON,
  AGENT,
  { id: 'marta.nowak', name: 'Marta Nowak' },
  { id: 'david.miller', name: 'David Miller' },
];

export const SECTIONS: readonly Section[] = [
  {
    id: 'executive-summary',
    title: '1. Executive summary',
    html: '<h2>Executive summary</h2>'
      + '<p>This report reviews the results of Northwind Distribution GmbH ("NDG"), the German distributor of the '
      + 'Northwind group, for the financial year ending 31 December 2024.</p>'
      + '<p>NDG buys finished goods from its suppliers and resells them to retailers in Germany and Austria. Revenue grew '
      + 'by 6% to EUR 48.2 million, mainly because of new retail accounts in Austria.</p>'
      + '<p><comment-start name="thread-margin"></comment-start>In FY2024 NDG earned an operating margin of 2.1%, which falls '
      + 'within the target range of 1.4% to 4.2% of the annual plan.<comment-end name="thread-margin">'
      + '</comment-end> We therefore conclude that NDG met its profitability target for the year.</p>'
      + '<p>No bank loans were in place during the year.</p>',
    commentThreads: [{
      threadId: 'thread-margin',
      comments: [{
        commentId: 'comment-margin-1',
        authorId: 'marta.nowak',
        content: '<p>Please check these numbers against the final management accounts before we send the draft.</p>',
        createdAt: '2026-09-30T08:15:00.000Z',
      }],
    }],
    suggestions: [],
    updatedAt: '2026-09-30T08:15:00.000Z',
    updatedBy: 'marta.nowak',
  },
  {
    id: 'scope',
    title: '2. Scope of the report',
    html: '<h2>Scope of the report</h2>'
      + '<p>This report covers the following activities of NDG:</p>'
      + '<ul><li>the sale of finished goods to retailers in Germany and Austria;</li>'
      + '<li>the logistics services that NDG buys from external carriers'
      + '<suggestion-start name="insertion:suggestion-markup:marta.nowak"></suggestion-start>, under contracts renewed each year'
      + '<suggestion-end name="insertion:suggestion-markup:marta.nowak"></suggestion-end>.</li></ul>'
      + '<p>The report covers the financial year ending 31 December 2024. Activities of other group companies are out of '
      + 'scope.</p>',
    commentThreads: [],
    suggestions: [{
      id: 'suggestion-markup',
      type: 'insertion',
      authorId: 'marta.nowak',
      createdAt: '2026-09-30T08:20:00.000Z',
    }],
    updatedAt: '2026-09-30T08:20:00.000Z',
    updatedBy: 'marta.nowak',
  },
  {
    id: 'financing',
    title: '5. Financing',
    html: '<h2>Financing</h2>'
      + '<p>NDG has no bank loans. Its working capital is financed by trade payables to its suppliers, settled within 60 '
      + 'days.</p>'
      + '<figure class="table"><table><thead><tr><th>Lender</th><th>Borrower</th><th>Principal</th><th>Interest rate</th></tr>'
      + '</thead><tbody><tr><td>None</td><td>None</td><td>-</td><td>-</td></tr></tbody></table></figure>',
    commentThreads: [],
    suggestions: [],
    updatedAt: '2026-09-29T14:00:00.000Z',
    updatedBy: 'david.miller',
  },
];
