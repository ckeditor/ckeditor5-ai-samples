import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import {
  stringArgument,
  toolError,
  toolResult,
  type CallToolResult,
  type McpTools,
  type Tool,
} from 'ckeditor5-ai-samples-shared/backend/mcp-server';
import type { Band, Check, CheckResult, Checklist, Severity, Source, Verdict } from '../checklist/types.js';

export const CHECK_TOOL = 'runCheck';

/**
 * Scores the text of one document section against one check of the checklist, and adds the outside source that the
 * check cites. This is the rules engine of the example. Your own check service can decide in any other way.
 */
export class ChecklistChecker {
  readonly checkIds: readonly string[];

  private readonly checks: Map<string, Check>;
  private readonly references: Record<string, Source>;

  constructor(checklist: Checklist = loadDefaultChecklist(), references: Record<string, Source> = loadDefaultReferences()) {
    this.checks = new Map(checklist.checks.map(check => [check.id, check]));
    this.checkIds = checklist.checks.map(check => check.id);
    this.references = references;
  }

  check(checkId: string, sectionText: string): CheckResult {
    const check = this.checks.get(checkId);

    if (!check) {
      throw new Error(`The checklist has no check "${checkId}". The checks are: ${this.checkIds.join(', ')}.`);
    }

    const sources = this.findSources(check);
    const { verdict, severity } = this.score(check, sectionText);

    return {
      checkId,
      rule: check.rule,
      preferredWording: check.preferredWording,
      verdict,
      severity,
      sources,
    };
  }

  private findSources(check: Check): Source[] {
    const reference = check.reference ? this.references[check.reference] : undefined;

    return reference ? [reference] : [];
  }

  private score(check: Check, sectionText: string): { verdict: Verdict; severity: Severity } {
    if (!sectionText.trim()) {
      return { verdict: 'missing', severity: check.missingSeverity ?? 'red' };
    }

    let severity: Severity;

    if (check.test.type === 'contains') {
      const lower = sectionText.toLowerCase();
      const missing = check.test.phrases.some(phrase => !lower.includes(phrase.toLowerCase()));

      severity = missing ? check.test.otherwise : 'green';
    } else {
      const value = new RegExp(check.test.pattern, 'i').exec(sectionText)?.[1];

      severity = value === undefined ? 'yellow' : bandOf(Number(value), check.test.bands);
    }

    return { verdict: severity === 'green' ? 'aligned' : 'deviation', severity };
  }
}

/**
 * Exposes `runCheck` as an MCP tool backed by `ChecklistChecker`.
 */
export class CheckTools implements McpTools {
  readonly tools: readonly Tool[];

  private readonly checker: ChecklistChecker;

  constructor(checker: ChecklistChecker = new ChecklistChecker()) {
    this.checker = checker;
    this.tools = [
      {
        name: CHECK_TOOL,
        description:
          'Run one check of the review checklist on one section of the document. Returns the rule, the outside '
          + 'sources, the verdict, and the severity. Pass the full text of the section as it is in the document, '
          + 'or an empty string when the document has no such section.',
        inputSchema: {
          type: 'object',
          properties: {
            checkId: {
              type: 'string',
              enum: [...checker.checkIds],
              description: 'The ID of the check in the checklist.',
            },
            sectionText: {
              type: 'string',
              description: 'The text of the section in the document. Empty when the section is missing.',
            },
          },
          required: ['checkId', 'sectionText'],
        },
      },
    ];
  }

  async call(name: string, args: Record<string, unknown> | undefined): Promise<CallToolResult> {
    if (name !== CHECK_TOOL) {
      return toolError(`Unknown tool \`${name}\`.`);
    }

    try {
      const checkId = stringArgument(args, 'checkId');
      const sectionText = args?.sectionText;

      if (typeof sectionText !== 'string') {
        return toolError('The call needs `sectionText` as a string.');
      }

      const result = this.checker.check(checkId, sectionText);

      logFlow(`Check service — ${checkId}`, { Verdict: result.verdict, Severity: result.severity });

      return toolResult(JSON.stringify(result));
    } catch (error) {
      return toolError(error instanceof Error ? error.message : String(error));
    }
  }
}

function bandOf(value: number, bands: Band[]): Severity {
  const band = bands.find(({ max, min }) => (max === undefined || value <= max) && (min === undefined || value >= min));

  return band?.severity ?? 'red';
}

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8')) as T;
}

function loadDefaultChecklist(): Checklist {
  return readJson<Checklist>('../checklist/checklist.json');
}

function loadDefaultReferences(): Record<string, Source> {
  return readJson<Record<string, Source>>('./data/references.json');
}
