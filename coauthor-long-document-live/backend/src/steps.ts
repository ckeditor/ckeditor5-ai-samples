import type { Step } from 'ckeditor5-ai-samples-shared/backend/steps';
import type { SectionBoundaryChecker } from './sections.js';

const WRITE_TOOLS: Record<string, string> = {
  editDocument: 'Edited text',
  replaceBlocks: 'Replaced a passage',
  rewriteBlocks: 'Rewrote a passage',
  insertBlocks: 'Added a passage',
  removeBlocks: 'Removed a passage',
  moveBlocks: 'Moved a passage',
};

type ToolCall = { toolName: string; input: unknown };
type ToolOutput = { type: 'tool-error'; error: unknown } | { type: 'tool-result'; output: unknown };
export type ToolExecutionEndEvent = { toolCall: ToolCall; toolOutput: ToolOutput };

/**
 * Translates Coauthor agent tool calls into human-readable progress steps for the assistant panel.
 */
export class ReportStepReporter {
  private readonly baselineHtml: string;
  private readonly sections: SectionBoundaryChecker;
  private readonly emit: (step: Step) => void;

  constructor(baselineHtml: string, sections: SectionBoundaryChecker, emit: (step: Step) => void) {
    this.baselineHtml = baselineHtml;
    this.sections = sections;
    this.emit = emit;
  }

  onToolExecutionEnd({ toolCall, toolOutput }: ToolExecutionEndEvent): void {
    const input = asRecord(toolCall.input);
    const failed = toolOutput.type === 'tool-error'
      || /"accepted"\s*:\s*false|"isError"\s*:\s*true/.test(JSON.stringify(toolOutput));

    if (toolCall.toolName in WRITE_TOOLS) {
      const section = this.sectionAt(input);

      this.emit({
        kind: 'edit',
        text: `${WRITE_TOOLS[toolCall.toolName]}${section ? ` in ${section}` : ''}`,
        tag: failed ? 'refused' : 'checked',
      });

      return;
    }

    if (toolCall.toolName === 'searchDocument' && typeof input?.query === 'string') {
      this.emit({ kind: 'read', text: `Searched the report for "${shorten(input.query)}"` });
    } else if (toolCall.toolName === 'readDocument') {
      const section = this.sectionAt(input);

      this.emit({ kind: 'read', text: section ? `Read ${section}` : 'Read the outline of the report' });
    } else if (toolCall.toolName === 'validateHtml') {
      this.emit({ kind: 'check', text: 'Checked the new HTML against the editor', tag: failed ? 'refused' : 'checked' });
    } else if (toolCall.toolName === 'getEditorGuidance') {
      this.emit({ kind: 'read', text: 'Read how this editor formats content' });
    }
  }

  private sectionAt(input: Record<string, unknown> | null): string | null {
    const blockId = firstBlockId(input);
    const sectionId = blockId ? this.sections.sectionOfBlock(this.baselineHtml, blockId) : null;
    const section = sectionId ? this.sections.find(sectionId) : undefined;

    return section ? this.sections.shortTitle(section) : null;
  }
}

function firstBlockId(input: Record<string, unknown> | null): string | null {
  if (!input) {
    return null;
  }

  const firstItem = (list: unknown) => Array.isArray(list) ? list[0] : undefined;
  const fromEntry = (entry: unknown) => {
    const record = asRecord(entry);

    return record ? (record.inBlock ?? record.from ?? record.block) : entry;
  };
  const candidate = input.from
    ?? input.block
    ?? firstItem(input.targets)
    ?? fromEntry(firstItem(input.blocks))
    ?? fromEntry(firstItem(input.edits));

  return typeof candidate === 'string' ? candidate : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? value as Record<string, unknown> : null;
}

function shorten(text: string): string {
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
}
