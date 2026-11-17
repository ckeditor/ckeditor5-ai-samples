import type { EditMode } from './api.js';

const OPTIONS: Array<{ mode: EditMode; label: string; title: string }> = [
  { mode: 'suggest', label: 'Suggest', title: 'The agent\'s edits arrive as suggestions, which you accept or reject' },
  { mode: 'direct', label: 'Edit', title: 'The agent\'s edits change the document directly' },
];

/**
 * A radio group choosing how the agent's edits reach the document. The chat reads its value when a prompt is sent.
 */
export function createModeSelector(container: HTMLElement): { readonly value: EditMode } {
  const group = document.createElement('fieldset');
  group.className = 'apply-mode';

  const legend = document.createElement('legend');
  legend.textContent = 'AI changes';
  group.append(legend);

  for (const { mode, label, title } of OPTIONS) {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'apply-mode';
    input.value = mode;
    input.checked = mode === 'suggest';

    const option = document.createElement('label');
    option.className = 'apply-mode__option';
    option.title = title;
    option.append(input, label);

    group.append(option);
  }

  container.append(group);

  return {
    get value() {
      return group.querySelector<HTMLInputElement>('input:checked')!.value as EditMode;
    },
  };
}
