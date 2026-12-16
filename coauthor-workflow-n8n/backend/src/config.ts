// The values that the backend and the setup of n8n (`scripts/n8n.ts`) share.

// The ID of the example document in Cloud Services. The first editor that opens it creates it from
// `frontend/src/initialdata.ts`. After that, the editors and the workflow load it from Cloud Services. Give it a new
// value to start again, and run `npm run n8n` again.
export const DOCUMENT_ID = 'coauthor-workflow-n8n-demo';

// Where the page and n8n run. The workflow calls the backend of the page, and the backend calls n8n.
export const APP_URL = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
export const N8N_URL = `http://localhost:${process.env.N8N_PORT ?? 5678}`;

// The form that starts the workflow: the path of the "Deal form" node in `n8n/workflow.json`.
export const FORM_URL = `${N8N_URL}/form/deal-update`;
