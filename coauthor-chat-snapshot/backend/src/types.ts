import { collaborationDataSchema, snapshotSchema, type DocumentSnapshot } from 'ckeditor5-ai-samples-shared/backend/snapshot';
import { z } from 'zod';

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  userMsg: z.string().min(1),
  // What the browser does with the agent's changes: review them, apply them, or add them as suggestions. The backend
  // only stores it, so a conversation loaded from history shows each reply the way it was handled.
  applyMode: z.enum(['propose', 'apply', 'suggest']).default('propose'),
  snapshot: snapshotSchema.refine(({ content, selection }) => {
    // Disjoint ranges keep the selected HTML at most as large as the snapshot.
    const ranges = [...(selection.main ?? [])].sort((a, b) => a.start - b.start);
    return ranges.every(({ start, end }, i) =>
      start >= (ranges[i - 1]?.end ?? 0) && start <= end && end <= content.main.length,
    );
  }, 'Selection ranges must be disjoint and within the snapshot.'),
  collaborationData: collaborationDataSchema.default({ commentThreads: [], suggestions: [] }),
});

// The person's decision on each change of a proposal, in the order of the changes in the browser.
export const reviewSchema = z.object({
  states: z.array(z.enum(['pending', 'accepted', 'rejected'])),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ReviewStates = z.infer<typeof reviewSchema>['states'];
export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  applyMode: ChatRequest['applyMode'];
  proposal: {
    snapshot: DocumentSnapshot;
    modifiedHtml: string;
  } | null;
  reviewStates?: ReviewStates;
  processingError?: string;
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;
