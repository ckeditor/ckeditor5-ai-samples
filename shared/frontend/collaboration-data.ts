import type { Editor } from 'ckeditor5';
import { CommentsRepository, TrackChanges } from 'ckeditor5-premium-features';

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
