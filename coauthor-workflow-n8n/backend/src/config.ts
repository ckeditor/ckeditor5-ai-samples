export const DOCUMENT_ID = 'coauthor-workflow-n8n-demo';

export function appUrl(): string {
  return `http://127.0.0.1:${process.env.PORT ?? 3000}`;
}

export function n8nUrl(): string {
  return `http://localhost:${process.env.N8N_PORT ?? 5678}`;
}

export function formUrl(): string {
  return `${n8nUrl()}/form/deal-update`;
}
