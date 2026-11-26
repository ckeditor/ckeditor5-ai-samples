import { Plugin, type PluginConstructor } from 'ckeditor5';
import { Comments, TrackChanges, Users } from 'ckeditor5-premium-features';

export type LocalUser = { id: string; name: string };

/**
 * Creates a CKEditor 5 plugin that registers and selects a single local user for Comments and Track Changes.
 */
export function createSingleUserPlugin(user: LocalUser): PluginConstructor {
  return class SingleUserIntegration extends Plugin {
    static get requires() {
      return [Users, Comments, TrackChanges] as const;
    }

    init(): void {
      const users = this.editor.plugins.get(Users);

      users.addUser(user);
      users.defineMe(user.id);
    }
  };
}
