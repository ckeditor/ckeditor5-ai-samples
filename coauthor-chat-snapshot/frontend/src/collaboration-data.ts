import type { Editor } from 'ckeditor5';
import { CommentsRepository, TrackChanges } from 'ckeditor5-premium-features';

/**
 * The comment threads and suggestions that the markers in the snapshot HTML name. The backend sends them to Coauthor
 * next to the snapshot, so its editor loads the document with the comments and suggestions in place. Your app may
 * already keep them in its database; then the backend can read them there instead.
 */
export type CollaborationData = {
  commentThreads: unknown[];
  suggestions: unknown[];
};

export function captureCollaborationData(editor: Editor): CollaborationData {
  return {
    commentThreads: editor.plugins.get(CommentsRepository).getCommentThreads({ skipNotAttached: true, toJSON: true }),
    suggestions: editor.plugins.get(TrackChanges).getSuggestions({ skipNotAttached: true, toJSON: true }),
  };
}
