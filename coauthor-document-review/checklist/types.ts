export type Checklist = {
  name: string;
  version: string;
  subject: string;
  guidance?: string;
  checks: Check[];
};

export type Check = {
  id: string;
  title: string;
  headings: string[];
  rule: { id: string; text: string };
  preferredWording: string;
  test: TextTest;
  missingSeverity?: Severity;
  insertAfter?: string;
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

export type CheckResult = {
  checkId: string;
  rule: { id: string; text: string };
  preferredWording: string;
  verdict: Verdict;
  severity: Severity;
  sources: Source[];
};
