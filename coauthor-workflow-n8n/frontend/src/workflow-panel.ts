import type { Person } from 'ckeditor5-ai-samples-shared/frontend/people';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

// Mirrors what `GET /review-requests` answers in `backend/src/server.ts`.
type ReviewRequest = { summary: string; suggestions: number };

const POLL_INTERVAL_MS = 2000;

/**
 * The panel of the workflow, where the other samples have the assistant. It has no chat, because a form in n8n starts
 * the workflow. The panel shows the reviews that the workflow asks for, and tells the workflow when a review is done.
 */
export function showWorkflowPanel(container: HTMLElement, user: Person, formUrl: string): void {
  container.innerHTML = `
    <div class="assistant">
      <div class="assistant__head">
        <span class="avatar avatar_agent">CW</span>
        <div class="assistant__name">
          <div class="assistant__title">Contract workflow</div>
          <div class="assistant__scope">Runs in n8n</div>
        </div>
        <div class="assistant__actions"><a class="btn btn_quiet" target="_blank">Change the deal</a></div>
      </div>
      <div class="assistant__feed"></div>
    </div>`;
  container.querySelector('a')!.href = formUrl;

  const feed = container.querySelector<HTMLElement>('.assistant__feed')!;
  let shown: string | undefined;

  async function refresh(): Promise<void> {
    const { requests } = await requestJson<{ requests: ReviewRequest[] }>('/review-requests');

    if (JSON.stringify(requests) !== shown) {
      shown = JSON.stringify(requests);
      feed.replaceChildren(...(requests.length ? [...requests.map(showRequest), doneButton()] : [idleNote()]));
    }
  }

  function idleNote(): HTMLElement {
    return element('p', 'msg msg_assistant', 'No review waits. When the deal changes, the workflow suggests the changes to this contract and asks for a review here.');
  }

  function showRequest({ summary, suggestions }: ReviewRequest): HTMLElement {
    const head = element('div', 'run__head');

    head.append(
      element('span', 'state state_working', 'Review waits'),
      element('span', '', `${suggestions} suggestion${suggestions === 1 ? '' : 's'}`),
    );

    const request = element('div', 'run');

    request.append(head, element('p', '', summary));

    return request;
  }

  // The reviewer accepts or rejects the suggestions in the editor first. The click continues the workflow in n8n.
  function doneButton(): HTMLElement {
    const button = element('button', 'btn', 'Review done') as HTMLButtonElement;

    button.addEventListener('click', async () => {
      button.disabled = true;

      try {
        await requestJson(`/review-requests/done?user=${user.id}`, { method: 'POST' });
        await refresh();
      } catch (error) {
        feed.append(element('p', 'msg msg_error', (error as Error).message));
        button.disabled = false;
      }
    });

    return button;
  }

  setInterval(() => void refresh().catch(() => {}), POLL_INTERVAL_MS);
  void refresh();
}

function element(tag: string, className: string, text = ''): HTMLElement {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}
