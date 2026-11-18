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
