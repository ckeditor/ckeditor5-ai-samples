# Workflow engine with Coauthor: an n8n workflow edits the live document

A workflow in [n8n](https://n8n.io/) keeps a contract in step with a deal. When the deal changes, the workflow runs an agent that
edits the contract in CKEditor&nbsp;5 with the tools of Coauthor. The edits arrive as suggestions by "Contract workflow". Then the
workflow asks the legal team for a review and waits, for days if it has to, until a reviewer is done.

Nobody chats with the agent, and the backend of the page has no agent, no model and no call to Coauthor. The workflow engine
takes the place of your backend: it signs the token, opens the session, runs the agent, and applies the edits.

## What you need

- **Node.js 22 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers real-time collaboration, Comments, Track Changes and the Editing Toolkit.
- **An API key of Anthropic**, for the model of the agent step.

You do not install n8n: `npm run n8n` downloads it with `npx`, which takes a few minutes the first time.

## Run it

1. Copy `.env.example` to `.env`, and fill in your values. `.env.example` says where to find each one in the
   [Customer Portal](https://portal.ckeditor.com/).

2. Install the packages:

   ```sh
   npm install
   ```

3. Upload the editor bundle. Coauthor checks and applies the edits of the workflow with this copy of the editor. You do this once:

   ```sh
   npm run upload-bundle
   ```

4. Start the page, and open [http://localhost:3000](http://localhost:3000). The editor creates the contract in Cloud Services
   from the example content, so open the page once before the workflow runs.

   ```sh
   npm start
   ```

5. In a second terminal, set up and start n8n. The command puts your keys in the credential store of n8n, imports
   [`n8n/workflow.json`](n8n/workflow.json) with the values of your environment, and publishes the workflow.

   ```sh
   npm run n8n
   ```

6. Open the [agreement form](http://localhost:3000/form.html) in a separate tab. Enter an annual fee of `52000`,
   choose **Net 45** and **Premium**, and click **Submit for review**.

7. Watch the contract. In about a minute, the suggestions of "Contract workflow" arrive: the fee and the payment terms change in
   the text and in the table, and the support clause changes. A short summary appears below the editor while a review is pending.

8. Accept or reject the suggestions as you would a colleague's, then click **Complete review**. The workflow continues with its next
   step.

To see the workflow and its runs, open [http://localhost:5678](http://localhost:5678). n8n asks you to create its owner account
first. The account stays on your computer, in `.n8n/` of this folder.

## One run of the workflow

| Node | What it does |
| --- | --- |
| **Deal form** | Starts the run with the new terms of the deal. It stands for the trigger of your CRM. |
| **Settings** | Holds the values of your environment: the address of Coauthor, the document, the address of the page. |
| **Sign token** | Signs the backend token of Coauthor with your access key, from the credential store of n8n. |
| **Open session** | `POST …/sessions`: a session on the live document, in suggest mode, for the actor "Contract workflow". |
| **Contract agent** | Reads and edits the working copy of the session with the MCP tools of Coauthor. Coauthor checks each edit against your editor, so the agent corrects a rejected edit itself. |
| **Apply edits** | `POST …/apply`: writes all edits into the document in one step. Every open editor shows them at once. |
| **Close session** | `POST …/close`. If the agent fails, **Close session after a failure** closes the session with no apply. |
| **Ask for a review** | Tells the backend of the page that a review waits, with the address that continues the run. |
| **Message the reviewers** | Posts to Slack. It is turned off, because it needs your Slack account. |
| **Wait for the review** | Stops the run until the page calls the address. n8n keeps the run meanwhile. |
| **Your next step** | Does nothing. Put here what your process does after the review. |

The agent gets a session token, which works for its own session only. In n8n, the credential of the MCP client is an expression,
`{{ $('Open session').first().json.token }}`, so each run sends the token of its own session.

## The files

| File | What it holds |
| --- | --- |
| [`frontend/form.html`](frontend/form.html) | A separate page that embeds the published form |
| [`n8n/form.css`](n8n/form.css) | Styles for the form and its confirmation, loaded by the setup script |
| [`n8n/workflow.json`](n8n/workflow.json) | The workflow. Every node has a note that says what it does |
| [`scripts/n8n.ts`](scripts/n8n.ts) | Imports the credentials and the workflow into n8n, and starts n8n |
| [`backend/src/server.ts`](backend/src/server.ts) | The backend of the page: the token of the editor, and the reviews that the workflow asks for |
| [`backend/src/config.ts`](backend/src/config.ts) | The ID of the document, and the addresses of the page and n8n |
| [`frontend/src/main.ts`](frontend/src/main.ts) | The editor, connected to the document in Cloud Services |
| [`frontend/src/workflow-panel.ts`](frontend/src/workflow-panel.ts) | The summary and the **Complete review** button |
| [`editor/plugins.ts`](editor/plugins.ts), [`editor/bundle.ts`](editor/bundle.ts) | The plugins that the browser editor and the editor bundle share |

The look of the page, the token of the editor and the upload of the bundle come from [`shared/`](../shared), which all the
samples use.

## Update to your setup

- **Your form.** Change the fields in the form trigger and the styles in `n8n/form.css`, then run `npm run n8n` again.
  The form runs separately from the editor. Its published URL is `http://localhost:5678/form/deal-update` by default.
- **Your trigger.** Replace the "Deal form" node with the trigger of the system where your data changes, and point the prompt of
  "Contract agent" at its fields.
- **Your model.** Replace the "Model" node with the chat model node of another provider.
- **Your notification.** Give "Message the reviewers" a Slack credential and a channel, and turn it on. Or use the node of your
  e-mail or task system.
- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` and `npm run n8n` again.
- **Your documents.** The example works on one document, `DOCUMENT_ID` in `backend/src/config.ts`. In your workflow, an earlier
  step names the document, for example from the record of the deal.
- **A step with no model.** A fixed edit, such as a new price, needs no agent. An HTTP Request node calls a tool of Coauthor,
  `POST …/sessions/{id}/tools/editDocument`, in the same session.

To start again from the example content, give `DOCUMENT_ID` a new value, and run `npm start` and `npm run n8n` again.

## Checks

```sh
npm run typecheck
npm test
```

The tests replace n8n with a fake, so they need no keys.

## Limits of the example

- The form and the backend of the page have no sign-in. Anyone who can reach them can start a run or continue one.
- The workflow needs the document to exist. Open the page once before the first run.
- The reviews that wait are kept in memory. If the backend stops, the runs that wait in n8n stay there: continue them from n8n.
- **Complete review** continues every run that waits, and does not check that the suggestions are decided.
- A run that stops between "Open session" and "Close session", for example when n8n stops, leaves its session open. The next
  run then gets `409 session-already-open` until the session ends, after one hour.
