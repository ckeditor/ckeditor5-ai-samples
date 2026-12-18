import { App, applyDocumentTheme } from '@modelcontextprotocol/ext-apps';
import type { ReviewCardData, SuggestionChange } from '../backend/src/review-card.js';

const SHOWN = 6;

const root = document.getElementById('card')!;
const app = new App({ name: 'Review card', version: '1.0.0' }, {}, { autoResize: true });

function applyTheme(): void {
  const theme = app.getHostContext()?.theme;

  if (theme) {
    applyDocumentTheme(theme);
  }
}

function escape(value: string): string {
  return value.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
}

function changeHtml(change: SuggestionChange): string {
  const parts: string[] = [];

  if (change.removed) {
    parts.push(`<del>${escape(change.removed)}</del>`);
  }

  if (change.removed && change.added) {
    parts.push('<span class="arrow" aria-label="becomes">→</span>');
  }

  if (change.added) {
    parts.push(`<ins>${escape(change.added)}</ins>`);
  }

  if (change.detail) {
    parts.push(`<span>${escape(change.detail)}</span>`);
  }

  const author = change.mine ? '' : `<span class="author">${escape(change.author)}</span>`;

  return `<li><span class="kind">${escape(change.kind)}</span><span class="text">${parts.join(' ')}</span>${author}</li>`;
}

function changesHtml(changes: SuggestionChange[]): string {
  if (!changes.length) {
    return '';
  }

  const more = changes.length > SHOWN ? `<p class="more">and ${changes.length - SHOWN} more in the report</p>` : '';

  return `<div class="changes"><ul>${changes.slice(0, SHOWN).map(changeHtml).join('')}</ul>${more}</div>`;
}

function render({ reportName, title, url, total, mine, actor, changes }: ReviewCardData): void {
  root.innerHTML = `
    <div class="mark" aria-hidden="true"></div>
    <div class="body">
      <p class="eyebrow"></p>
      <h1></h1>
      <p class="status"><span class="dot" aria-hidden="true"></span><span class="waiting"></span></p>
      <p class="mine"></p>
    </div>
    <button type="button" class="open">Review in the report</button>
    ${changesHtml(changes)}`;
  root.querySelector('.mark')!.textContent = reportName.charAt(0);
  root.querySelector('.eyebrow')!.textContent = `${reportName} · Section`;
  root.querySelector('h1')!.textContent = title;
  root.querySelector('.waiting')!.textContent = total === 1 ? '1 suggestion waits for review' : `${total} suggestions wait for review`;
  root.querySelector('.mine')!.textContent = `${mine} by ${actor}. Nothing changes until someone accepts them.`;
  root.querySelector('.open')!.addEventListener('click', () => {
    const openHere = () => window.open(url, '_blank', 'noopener');

    app.openLink({ url }).then(result => result.isError && openHere(), openHere);
  });
  root.hidden = false;
}

app.addEventListener('toolresult', result => {
  const card = result.structuredContent as ReviewCardData | undefined;

  if (card?.url) {
    render(card);
  }
});
app.addEventListener('hostcontextchanged', applyTheme);

await app.connect();
applyTheme();
