import type { Editor } from 'ckeditor5';
import './selection.css';

/** Preview the model selection, including selections that span table cells. */
export function createSelectionPreview(editor: Editor): HTMLElement {
  const { model } = editor;
  const selection = model.document.selection;
  const preview = document.createElement('div');
  preview.className = 'selection-preview';
  preview.innerHTML = `
    <div><strong>Selected content</strong><div class="selection-preview__text"></div></div>
    <button type="button" aria-label="Remove selection" title="Remove selection">×</button>`;

  const text = preview.querySelector<HTMLElement>('.selection-preview__text')!;
  const remove = preview.querySelector('button')!;

  function update(): void {
    preview.hidden = selection.isCollapsed;
    if (preview.hidden) return;

    // Only the preview is shortened. The snapshot carries the original ranges.
    let excerpt = '';
    for (const range of selection.getRanges()) {
      for (const item of range.getItems()) {
        if (item.is('$textProxy')) excerpt += item.data;
        else if (item.is('element')) excerpt += ' ';
        if (excerpt.length >= 180) break;
      }
      if (excerpt.length >= 180) break;
      excerpt += ' ';
    }
    text.textContent = excerpt.trim().slice(0, 180) || 'Object';
  }

  remove.addEventListener('click', () => {
    model.change(writer => writer.setSelection(selection.getLastPosition()!));
    preview.closest('form')?.querySelector('textarea')?.focus();
  });
  selection.on('change:range', update);
  update();

  return preview;
}
