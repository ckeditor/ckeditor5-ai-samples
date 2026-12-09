import {
  Collection,
  IconTrackChanges,
  Plugin,
  SplitButtonView,
  UIModel,
  addListToDropdown,
  createDropdown,
  type ListDropdownItemDefinition,
} from 'ckeditor5';

const SUGGESTION_COMMANDS = [
  { commandName: 'acceptSelectedSuggestions', label: 'Accept all selected suggestions' },
  { commandName: 'discardSelectedSuggestions', label: 'Discard all selected suggestions' },
];

/**
 * The track changes dropdown of the toolbar, without "Accept all suggestions" and "Discard all suggestions". Those two
 * do nothing when one suggestion is in a place that the person cannot change, and the report usually holds suggestions
 * in the sections of other teams.
 */
export class TrackChangesMenu extends Plugin {
  static get pluginName() {
    return 'TrackChangesMenu' as const;
  }

  init(): void {
    const editor = this.editor;

    editor.ui.componentFactory.add('trackChangesMenu', locale => {
      const dropdown = createDropdown(locale, SplitButtonView);
      const trackChanges = editor.commands.get('trackChanges')!;
      const items = new Collection<ListDropdownItemDefinition>();

      dropdown.buttonView.set({ label: 'Track changes', tooltip: true, icon: IconTrackChanges });
      dropdown.buttonView.bind('isOn').to(trackChanges, 'value');
      dropdown.buttonView.on('execute', () => {
        trackChanges.execute();
        editor.editing.view.focus();
      });

      for (const { commandName, label } of SUGGESTION_COMMANDS) {
        const model = new UIModel({ withText: true, label, commandName });

        model.bind('isEnabled').to(editor.commands.get(commandName)!, 'isEnabled');
        items.add({ type: 'button', model });
      }

      addListToDropdown(dropdown, items);

      dropdown.on('execute', event => {
        const { commandName } = event.source as { commandName?: string };

        if (commandName) {
          editor.execute(commandName);
          editor.editing.view.focus();
        }
      });

      return dropdown;
    });
  }
}
