/**
 * The shape of a review checklist: the list of checks that one review runs on a document. `checklist.json` holds the
 * checklist of the example. Replace it with your own rules, such as a style guide or a regulatory checklist.
 */
export type Checklist = {
  name: string;
  version: string;
  /** What the checklist reviews, as the agent reads it in its instructions, for example "a supplier agreement". */
  subject: string;
  /** Extra instructions for the agent that hold for every check of this checklist. */
  guidance?: string;
  checks: Check[];
};

/**
 * One check of the checklist. It covers one section of the document: a heading with the blocks below it.
 */
export type Check = {
  id: string;
  title: string;
  /** Words from the heading of the section. The first section whose heading has one of them is the section of the check. */
  headings: string[];
  rule: { id: string; text: string };
  preferredWording: string;
  /** How the check service of the example scores the text of the section. Your own check service can decide in any other way. */
  test: TextTest;
  /** The severity when the document has no such section. */
  missingSeverity?: Severity;
  /** The ID of the check after whose section the agent inserts a missing section. */
  insertAfter?: string;
  /** The key of an outside source in `check-service/data/references.json` that the finding cites. */
  reference?: string;
};

export type Severity = 'green' | 'yellow' | 'red';
export type Verdict = 'aligned' | 'deviation' | 'missing';

export type Band = { max?: number; min?: number; severity: Severity };

export type TextTest =
  | { type: 'number'; pattern: string; unit: string; bands: Band[] }
  | { type: 'contains'; phrases: string[]; otherwise: Severity };

export type Source = {
  title: string;
  url: string;
  quote: string;
};

/**
 * The answer of the check service for one check. The backend and the review panel need only this shape, so a check
 * service of your own returns it too.
 */
export type CheckResult = {
  checkId: string;
  rule: { id: string; text: string };
  preferredWording: string;
  verdict: Verdict;
  severity: Severity;
  sources: Source[];
};
