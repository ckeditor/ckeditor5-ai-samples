import type { Editor, EditorConfig } from 'ckeditor5';
import {
  AIChatBalloon,
  DocumentCompare,
  ProposedChanges,
  ProposedChangesCollection,
  TrackChanges,
  type DocumentCompareSnapshot,
  type DocumentCompareSnapshotOptions,
  type ProposedChangeState,
  type ProposedChangeUpdatedEvent,
  type Suggestion,
} from 'ckeditor5-premium-features';

export const EDITING_TOOLKIT_PLUGINS = [DocumentCompare, ProposedChanges, AIChatBalloon];

const DEFAULT_AI_SOURCE = 'chatAgent';

export function editingToolkitConfig(channelId: string): EditorConfig {
  return {
    collaboration: { channelId },
    trackChanges: { showAISource: 'pill' },
  };
}

export type Snapshot = DocumentCompareSnapshot;
export type ReviewState = ProposedChangeState;

export function takeSnapshot(editor: Editor, options?: DocumentCompareSnapshotOptions): Snapshot {
  const snapshot = editor.plugins.get(DocumentCompare).makeSnapshot(options);

  if (!snapshot) {
    throw new Error('The editor could not take a snapshot of the document. Check that your license key covers the Editing Toolkit.');
  }

  return snapshot;
}

export function hasChanges(
  editor: Editor,
  snapshot: Snapshot,
  html: string,
  { aiSource = DEFAULT_AI_SOURCE }: { aiSource?: string } = {},
): boolean {
  return editor.plugins.get(DocumentCompare).computeChanges(snapshot, html, { aiSource }).length > 0;
}

export function proposeChanges(
  editor: Editor,
  snapshot: Snapshot,
  html: string,
  {
    states = [],
    onStatesChange,
    aiSource = DEFAULT_AI_SOURCE,
  }: {
    states?: ReviewState[];
    onStatesChange?: (states: ReviewState[]) => void;
    aiSource?: string;
  } = {},
): { element: HTMLElement; destroy(): void } | null {
  const changes = editor.plugins.get(DocumentCompare).computeChanges(snapshot, html, { aiSource });

  if (!changes.length) {
    return null;
  }

  const collection = new ProposedChangesCollection(
    changes.map((change, index) => states[index] ? { ...change, state: states[index] } : change),
  );
  const currentStates = collection.getChanges().map(change => change.state);

  collection.on<ProposedChangeUpdatedEvent>('changeUpdated', (_event, { index, change }) => {
    currentStates[index] = change.state;
    onStatesChange?.([...currentStates]);
  });

  const proposedChanges = editor.plugins.get(ProposedChanges);
  const controller = proposedChanges.createController(collection, { hasPreview: true });
  const view = proposedChanges.createView();

  controller.attachView(view);

  return {
    element: view.element!,
    destroy() {
      controller.destroy();
      view.destroy();
    },
  };
}

export function applyChanges(
  editor: Editor,
  snapshot: Snapshot,
  html: string,
  { asSuggestions, aiSource = DEFAULT_AI_SOURCE }: { asSuggestions: boolean; aiSource?: string },
): void {
  const documentCompare = editor.plugins.get(DocumentCompare);
  const patch = documentCompare.computePatch(snapshot, html, { asSuggestions, aiSource });

  documentCompare.applyPatch(patch);
}

/**
 * Applies differences between `snapshot` and `html` as tracked suggestions and returns the newly created suggestions.
 */
export function applyAsSuggestions(
  editor: Editor,
  snapshot: Snapshot,
  html: string,
  { aiSource = DEFAULT_AI_SOURCE }: { aiSource?: string } = {},
): Suggestion[] {
  const documentCompare = editor.plugins.get(DocumentCompare);
  const trackChanges = editor.plugins.get(TrackChanges);
  const knownIds = new Set(trackChanges.getSuggestions().map(suggestion => suggestion.id));

  documentCompare.applyPatch(documentCompare.computePatch(snapshot, html, { asSuggestions: true, aiSource }));

  return trackChanges.getSuggestions().filter(suggestion => !knownIds.has(suggestion.id));
}

/**
 * Serializes review state persistence so rapid bulk actions ("Apply all") only send the latest snapshot one at a time.
 */
export class ReviewStateSaver {
  private pending: ReviewState[] | null = null;
  private saving = false;

  constructor(private readonly persist: (states: ReviewState[]) => Promise<void>) {}

  save = (states: ReviewState[]): void => {
    this.pending = states;

    if (!this.saving) {
      void this.flush();
    }
  };

  private async flush(): Promise<void> {
    this.saving = true;

    while (this.pending) {
      const next = this.pending;
      this.pending = null;
      await this.persist(next).catch(error => console.error('Could not save the review.', error));
    }

    this.saving = false;
  }
}

const COMPARE_ERRORS: Record<string, string> = {
  'documentcompare-session-mismatch': 'The changes belong to an earlier editing session, for example from before a page reload. ' +
    'Send the request again.',
  'documentcompare-invalid-patch': 'The changes no longer fit the document. Send the request again.',
};

export function describeCompareError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  return COMPARE_ERRORS[message.split(' ', 1)[0]] ?? message;
}
