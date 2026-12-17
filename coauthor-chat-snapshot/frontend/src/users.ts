import { Plugin } from 'ckeditor5';
import { Comments, TrackChanges, Users } from 'ckeditor5-premium-features';

export class UsersIntegration extends Plugin {
  static get requires() {
    return [Users, Comments, TrackChanges] as const;
  }

  init(): void {
    const users = this.editor.plugins.get(Users);

    users.addUser({ id: 'user-1', name: 'Demo User' });
    users.addUser({ id: 'user-2', name: 'Alex Kim' });

    users.defineMe('user-1');
  }
}
