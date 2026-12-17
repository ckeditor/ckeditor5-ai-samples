import type { Person } from 'ckeditor5-ai-samples-shared/frontend/people';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

type ReviewRequest = { summary: string; suggestions: number };

export function showReviews(user: Person): void {
  const review = document.querySelector<HTMLElement>('#review')!;
  const count = review.querySelector<HTMLElement>('#count')!;
  const summaries = review.querySelector<HTMLElement>('#summaries')!;
  const done = review.querySelector('button')!;
  const notice = document.querySelector<HTMLElement>('#notice')!;
  let previous = '';
  let timer: number;
  let generation = 0;

  async function refresh(): Promise<void> {
    const current = ++generation;

    try {
      const { requests } = await requestJson<{ requests: ReviewRequest[] }>('/review-requests');

      if (current !== generation) return;
      const key = JSON.stringify(requests);
      if (key === previous) return;

      previous = key;
      notice.textContent = '';
      review.hidden = !requests.length;
      const total = requests.reduce((sum, request) => sum + request.suggestions, 0);
      count.textContent = `${total} suggestion${total === 1 ? '' : 's'}`;
      summaries.replaceChildren(...requests.map(({ summary }) => {
        const paragraph = document.createElement('p');
        paragraph.textContent = summary;
        return paragraph;
      }));
    } catch {
    } finally {
      if (current === generation) timer = window.setTimeout(refresh, 2000);
    }
  }

  done.addEventListener('click', async () => {
    generation++;
    window.clearTimeout(timer);
    done.disabled = true;
    try {
      await requestJson(`/review-requests/done?user=${encodeURIComponent(user.id)}`, { method: 'POST' });
      review.hidden = true;
      previous = '';
      notice.textContent = '';
    } catch (error) {
      notice.textContent = error instanceof Error ? error.message : 'Could not complete the review. Please try again.';
    } finally {
      done.disabled = false;
      void refresh();
    }
  });

  void refresh();
}
