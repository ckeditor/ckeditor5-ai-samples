// Compare, the browser part of the Editing Toolkit. The page uses it as the guides describe:
//
// * Comparing documents: https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/compare/editing-toolkit-comparing-documents.html
// * Proposing changes: https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/compare/editing-toolkit-proposing-changes.html
//
// The chat takes a snapshot when the person sends a message. The backend and the agent process its content. When the
// reply arrives, the chat either proposes the changes for review, or applies them at once.

import type { Editor, EditorConfig } from 'ckeditor5';
import {
  AIChatBalloon,
  DocumentCompare,
  ProposedChanges,
  ProposedChangesCollection,
  type DocumentCompareSnapshot,
  type ProposedChangeState,
  type ProposedChangeUpdatedEvent,
} from 'ckeditor5-premium-features';

/**
 * `DocumentCompare` takes the snapshot and compares the agent's HTML with it. `ProposedChanges` shows the changes for
 * review, and `AIChatBalloon` previews a change next to the content. The editor bundle has `DocumentCompare` too
 * (`editor/plugins.ts`), because Coauthor needs it.
 */
export const EDITING_TOOLKIT_PLUGINS = [DocumentCompare, ProposedChanges, AIChatBalloon];

/** Marks the agent's changes as made by AI in Track Changes. */
const AI_SOURCE = 'chatAgent';

/**
 * The editor configuration that the Proposed changes UI needs.
 *
 * `channelId` names the document in every snapshot and change. The UI requires it even without real-time
 * collaboration, and it does not turn on Cloud Services.
 */
export function editingToolkitConfig(channelId: string): EditorConfig {
  return {
    collaboration: { channelId },
    // A suggestion from the agent shows an "AI-generated" pill next to the person who added it.
    trackChanges: { showAISource: 'pill' },
  };
}

export type Snapshot = DocumentCompareSnapshot;
export type ReviewState = ProposedChangeState;

/**
 * Step 1: captures the document. The person can keep editing while the agent works: Compare merges the agent's changes
 * with those edits later.
 */
export function takeSnapshot(editor: Editor): Snapshot {
  const snapshot = editor.plugins.get(DocumentCompare).makeSnapshot();

  // When the license key does not cover the Editing Toolkit, the editor is read-only and there is no snapshot.
  if (!snapshot) {
    throw new Error('The editor could not take a snapshot of the document. Check that your license key covers the Editing Toolkit.');
  }

  return snapshot;
}

/**
 * Compares the agent's HTML with the snapshot it worked on, and shows the changes in the Proposed changes UI, with a
 * preview in a balloon. The person applies, suggests or rejects each change. Returns `null` when nothing changed.
 *
 * `states` restores the decisions made earlier on these changes. `onStatesChange` gets them after each decision, so the
 * app can save them.
 */
export function proposeChanges(
  editor: Editor,
  snapshot: Snapshot,
  html: string,
  { states = [], onStatesChange }: { states?: ReviewState[]; onStatesChange?: (states: ReviewState[]) => void } = {},
): { element: HTMLElement; destroy(): void } | null {
  const changes = editor.plugins.get(DocumentCompare).computeChanges(snapshot, html, { aiSource: AI_SOURCE });

  if (!changes.length) {
    return null;
  }

  // A change without a saved state starts as pending.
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

/**
 * Applies the differences between the snapshot and the agent's HTML at once, directly or as suggestions, without a
 * review.
 */
export function applyChanges(editor: Editor, snapshot: Snapshot, html: string, { asSuggestions }: { asSuggestions: boolean }): void {
  const documentCompare = editor.plugins.get(DocumentCompare);
  const patch = documentCompare.computePatch(snapshot, html, { asSuggestions, aiSource: AI_SOURCE });

  documentCompare.applyPatch(patch);
}

// `applyPatch()` checks the patch before it changes anything. These errors leave the document as it was.
const COMPARE_ERRORS: Record<string, string> = {
  'documentcompare-session-mismatch': 'The changes belong to an earlier editing session, for example from before a page reload. ' +
    'Send the request again.',
  'documentcompare-invalid-patch': 'The changes no longer fit the document. Send the request again.',
};

/** A message for the person about an error of Compare. */
export function describeCompareError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  return COMPARE_ERRORS[message.split(' ', 1)[0]] ?? message;
}
