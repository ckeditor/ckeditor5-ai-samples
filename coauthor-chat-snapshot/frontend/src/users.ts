import { Plugin } from 'ckeditor5';
import { Comments, TrackChanges, Users } from 'ckeditor5-premium-features';

export const currentUser = { id: 'user-1', name: 'Maria Novak', role: 'People team' };

// Users must be defined before the collaboration features load the data that references them (comment authors,
// suggestion authors), so they are added in a plugin's `init()`.
// See https://ckeditor.com/docs/ckeditor5/latest/features/collaboration/users.html

/**
 * Defines the users of the demo and which of them is the local user.
 */
export class UsersIntegration extends Plugin {
  static get requires() {
    return [Users, Comments, TrackChanges] as const;
  }

  init(): void {
    const users = this.editor.plugins.get(Users);

    // Provide user data from your database.
    users.addUser({ id: currentUser.id, name: currentUser.name });
    users.addUser({ id: 'user-2', name: 'Alex Kim' });

    // Define the local user.
    users.defineMe(currentUser.id);
  }
}
