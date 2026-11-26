/**
 * Calls the backend of the example with a JSON body, and returns its JSON answer. An error answer throws with the
 * message that the backend gave.
 */
export async function requestJson<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(path, {
    method,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(error?.error ?? `Request failed (HTTP ${response.status}).`);
  }

  return response.status === 204 ? undefined as T : response.json();
}

/**
 * Sends a POST JSON request and parses Server-Sent Events (`data: <json>\n\n`) from the streaming response body.
 */
export async function postSse<Event>(
  path: string,
  body: unknown,
  onEvent: (event: Event) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    const error = await response.json().catch(() => null) as { error?: string } | null;

    throw new Error(error?.error ?? `Request failed (HTTP ${response.status}).`);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';

  for (;;) {
    const { done, value } = await reader.read();

    if (done) {
      return;
    }

    buffer += value;

    const events = buffer.split('\n\n');

    buffer = events.pop()!;

    for (const event of events) {
      if (event.startsWith('data: ')) {
        onEvent(JSON.parse(event.slice(6)) as Event);
      }
    }
  }
}
