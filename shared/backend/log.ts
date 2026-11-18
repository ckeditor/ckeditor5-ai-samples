import { AsyncLocalStorage } from 'node:async_hooks';

export const flowContext = new AsyncLocalStorage<{ conversationId: string; requestId: string }>();

function formatValue(value: unknown): string {
  if (typeof value === 'string') return value;
  return JSON.stringify(value, null, 2) ?? String(value);
}

export function logFlow(title: string, details: Record<string, unknown> = {}, level: 'info' | 'error' = 'info') {
  const context = flowContext.getStore();
  const prefix = context ? ` [${context.requestId.slice(0, 8)}]` : '';
  const fields = Object.entries(details).map(([label, value]) => {
    const formatted = formatValue(value);
    return formatted.includes('\n')
      ? `  ${label}:\n${formatted.split('\n').map(line => `    ${line}`).join('\n')}`
      : `  ${label}: ${formatted}`;
  });
  const block = [`\n[${new Date().toISOString().slice(11, 19)}]${prefix} ${title}`, ...fields].join('\n');
  if (level === 'error') console.error(block);
  else console.log(block);
}

// Avoid serializing SDK errors wholesale: they can contain request bodies and headers.
export function errorDetails(error: unknown) {
  return error instanceof Error
    ? { name: error.name, message: error.message }
    : { name: 'UnknownError', message: String(error) };
}
