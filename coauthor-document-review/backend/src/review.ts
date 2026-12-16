import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import type { CoauthorSnapshotSessions, SnapshotDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import type { CheckResult, Checklist } from '../../checklist/types.js';
import { CHECK_TOOL, CheckServiceClient, type CheckServiceConnection } from './check-service.js';
import { SectionSplitter, type DocumentSections } from './sections.js';
import type { Finding, ReviewEvent, ReviewRequest } from './types.js';

export type ReviewAgent = {
  run(coauthorInstructions: string, tools: ToolSet, abortSignal: AbortSignal): Promise<void>;
};

export type DocumentReviewerConfig = {
  checklist: Checklist;
  sessions: Pick<CoauthorSnapshotSessions, 'open'>;
  checkService: Pick<CheckServiceClient, 'connect'>;
  agent: ReviewAgent;
};

/**
 * Runs one review of a document: it opens a Coauthor session on the snapshot, gives the agent the document tools, the
 * check service, and `reportFinding`, and turns each reported finding into an event with its own isolated change.
 *
 * Nothing here knows what the checklist is about. The checks, the check service, and the agent are passed in.
 */
export class DocumentReviewer {
  private readonly checklist: Checklist;
  private readonly sessions: Pick<CoauthorSnapshotSessions, 'open'>;
  private readonly checkService: Pick<CheckServiceClient, 'connect'>;
  private readonly agent: ReviewAgent;
  private readonly splitter = new SectionSplitter();

  constructor({ checklist, sessions, checkService, agent }: DocumentReviewerConfig) {
    this.checklist = checklist;
    this.sessions = sessions;
    this.checkService = checkService;
    this.agent = agent;
  }

  async run(request: ReviewRequest, emit: (event: ReviewEvent) => void, signal: AbortSignal): Promise<void> {
    const results = new Map<string, CheckResult>();
    const reported = new Set<string>();
    let error: string | undefined;

    const snapshot = this.splitter.split(request.snapshot.content.main);
    const headingOf = (checkId: string | undefined): string | null => {
      const check = this.checklist.checks.find(candidate => candidate.id === checkId);

      return (check && this.splitter.find(snapshot.sections, check.headings)?.heading) ?? null;
    };

    emit({
      type: 'started',
      checks: this.checklist.checks.map(({ id, title, insertAfter }) => ({
        id,
        title,
        heading: headingOf(id),
        anchor: headingOf(id) === null ? headingOf(insertAfter) : null,
      })),
    });

    const session = await this.sessions.open(request);
    let checkService: CheckServiceConnection | undefined;

    try {
      checkService = await this.checkService.connect();

      const baseline = this.splitter.split((await session.readWorkingCopy()).html);
      const tools = this.buildTools(session, checkService, snapshot, baseline, results, reported, emit);

      await this.agent.run(session.instructions, tools, signal);

      const proposed = new Set(
        this.checklist.checks
          .filter(check => reported.has(check.id))
          .map(check => this.splitter.find(snapshot.sections, check.headings)?.id ?? null),
      );
      const skipped = this.splitter.changedSections(
        baseline,
        this.splitter.split((await session.readWorkingCopy()).html),
        proposed,
      );

      if (skipped.length) {
        console.warn(`[review] Skipped edits outside reported checks: ${skipped.join(', ')}`);
      }
    } catch (cause) {
      if (!signal.aborted) {
        console.error('[review] The review failed.', cause);
        error = cause instanceof Error ? cause.message : 'The review failed.';
      }
    } finally {
      await Promise.allSettled([session.close(), checkService?.close()]);
    }

    emit({
      type: 'done',
      notChecked: this.checklist.checks.filter(check => !reported.has(check.id)).map(check => check.id),
      ...(error === undefined ? {} : { error }),
    });
  }

  private buildTools(
    session: SnapshotDocumentSession,
    checkService: CheckServiceConnection,
    snapshot: DocumentSections,
    baseline: DocumentSections,
    results: Map<string, CheckResult>,
    reported: Set<string>,
    emit: (event: ReviewEvent) => void,
  ): ToolSet {
    const runCheck = checkService.tools[CHECK_TOOL];

    return {
      ...session.tools,
      [CHECK_TOOL]: {
        ...runCheck,
        execute: async (input: { checkId?: string }, options: never) => {
          if (input.checkId) {
            emit({ type: 'checking', checkId: input.checkId });
          }

          const output = await runCheck.execute!(input, options);
          const result = CheckServiceClient.parseResult(output);

          if (result && !results.has(result.checkId)) {
            results.set(result.checkId, result);
          }

          return output;
        },
      } as ToolSet[string],
      reportFinding: tool({
        description:
          'Report the finding for one check of the checklist to the review panel. Call it once for each check, '
          + `after ${CHECK_TOOL} and after your edits to the section of that check.`,
        inputSchema: z.object({
          checkId: z.string().describe('The ID of the check in the checklist.'),
          rationale: z.string().min(1).describe('One or two plain sentences: what the section says and what the rule requires.'),
        }),
        execute: async ({ checkId, rationale }) => {
          const check = this.checklist.checks.find(candidate => candidate.id === checkId);
          const result = results.get(checkId);

          if (!check) {
            return `The checklist has no check "${checkId}".`;
          }

          if (!result) {
            return `Call ${CHECK_TOOL} for "${checkId}" first.`;
          }

          if (reported.has(checkId)) {
            return `The finding for "${checkId}" is already reported. Go to the next check.`;
          }

          const working = this.splitter.split((await session.readWorkingCopy()).html);
          const section = this.splitter.find(snapshot.sections, check.headings);
          const proposed = section?.id
            ? this.splitter.sectionChange(snapshot, baseline, working, section.id)
            : this.splitter.addedSection(snapshot, working, check.headings);
          const change = result.verdict === 'aligned' ? null : proposed;

          const finding: Finding = {
            checkId,
            title: check.title,
            verdict: result.verdict,
            severity: result.severity,
            rule: result.rule,
            rationale,
            sources: result.sources,
            change,
          };

          reported.add(checkId);
          emit({ type: 'finding', finding });

          return 'Reported. Go to the next check.';
        },
      }),
    };
  }
}
