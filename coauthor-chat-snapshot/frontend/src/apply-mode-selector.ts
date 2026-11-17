import type { ApplyMode } from './api.js';

const OPTIONS: Array<{ mode: ApplyMode; label: string; title: string }> = [
  { mode: 'propose', label: 'Propose', title: 'Review the AI changes before they reach the document' },
  { mode: 'apply', label: 'Apply', title: 'Apply the AI changes to the document at once' },
  { mode: 'suggest', label: 'Suggest', title: 'Add the AI changes to the document at once, as suggestions' },
];

/**
 * A radio group choosing what happens with the agent's changes. The chat reads its value when a message is sent.
 */
export function createApplyModeSelector(container: HTMLElement): { readonly value: ApplyMode } {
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
    input.checked = mode === 'propose';

    const option = document.createElement('label');
    option.className = 'apply-mode__option';
    option.title = title;
    option.append(input, label);

    group.append(option);
  }

  container.append(group);

  return {
    get value() {
      return group.querySelector<HTMLInputElement>('input:checked')!.value as ApplyMode;
    },
  };
}
