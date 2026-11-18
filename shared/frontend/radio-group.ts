export type RadioOption<Value extends string> = { value: Value; label: string; title?: string };

/**
 * A row of radio buttons with a legend, such as the choice of what happens with the agent's changes. Read `value` when
 * you need it, or pass `onChange`.
 */
export function createRadioGroup<Value extends string>(
  container: HTMLElement,
  { name, legend, options, value, onChange }: {
    name: string;
    legend: string;
    options: ReadonlyArray<RadioOption<Value>>;
    value: Value;
    onChange?: (value: Value) => void;
  },
): { readonly value: Value } {
  const group = document.createElement('fieldset');
  group.className = 'radio-group';

  const legendElement = document.createElement('legend');
  legendElement.textContent = legend;
  group.append(legendElement);

  for (const option of options) {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = option.value;
    input.checked = option.value === value;
    input.addEventListener('change', () => onChange?.(option.value));

    const label = document.createElement('label');
    label.className = 'radio-group__option';
    label.title = option.title ?? '';
    label.append(input, option.label);

    group.append(label);
  }

  container.append(group);

  return {
    get value() {
      return group.querySelector<HTMLInputElement>('input:checked')!.value as Value;
    },
  };
}
