# CKEditor AI context with Coauthor

A job in the backend keeps a context of CKEditor&nbsp;AI up to date. Its agent reads the recent HR documents and their review
comments with the tools of Coauthor, and finds the conventions of the company, such as "working days" and not "business days".
The backend writes them to the
[context library](https://ckeditor.com/docs/cs/latest/guides/ckeditor-ai/context-library.html) of CKEditor&nbsp;AI. The built-in
AI Quick Actions and AI Review then follow them, for every person.

Your agent with Coauthor can read many documents, but it is not next to the author. CKEditor&nbsp;AI is next to the author, but
it knows only what a call gives it. The context library is where the first feeds the second, so you build no Quick Actions and
no Review of your own.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor and CKEditor&nbsp;AI turned on.** [Contact us](https://ckeditor.com/contact/) to
  turn them on.
- **A license key** that covers real-time collaboration, Comments, Track Changes, CKEditor&nbsp;AI and the Editing Toolkit.
- **An API key of a model provider:** Anthropic, OpenAI, Google, xAI or Amazon Bedrock.

## Run it

Run the commands in this folder. `.env.example` says where to find each value of `.env`. Most of them are in the
[Customer Portal](https://portal.ckeditor.com/).

```sh
cp .env.example .env    # then fill in your values
npm install
npm run upload-bundle   # once: Cloud Services and Coauthor run this copy of your editor
npm start
```

`npm start` creates three recent documents with the comments of a reviewer, and one draft, in Cloud Services. It also creates
the context `house-conventions`, and removes its prompts.

1. Open [http://localhost:3000](http://localhost:3000), and open the draft **Sabbatical policy**. Select the paragraph under
   **Request**, open **AI Quick Actions** in the toolbar, and pick **Improve writing**. The context is empty, so the result does
   not follow the conventions. Reject it.
2. Open **Automations**, and click **Run now**. A run takes about half a minute. Click **Coauthor** under a result to see each
   step of the agent. When the run is done, the page lists the conventions that are in the context, each with the quotes that
   show it.
3. Open the draft again, and run the same Quick Action. The result now says "the People team" and "working days".
4. Open the AI panel from the toolbar, and run the review **House conventions**. It suggests a change for each place that breaks
   a convention.

To add a convention, open a recent document, add a comment that states it, and click **Run again**.

## How it works

1. A trigger starts the job. Here it is the **Run now** button. In your application, it is a schedule in your backend.
2. For each recent document, the backend opens a Coauthor session on the live document. The backend names the documents:
   Coauthor has no tool that lists them.
3. The agent reads the document with `readDocument`, `searchDocument`, `readComments` and `readSuggestions`. It gets no tool
   that writes. It returns the conventions of the document, each with a quote.
4. One more call of the model merges the findings into at most ten rules. The AI Service adds the context to every call, so the
   list stays short.
5. The backend replaces the prompts of the context with the rules, one prompt for each rule. It calls the Context Admin API of
   the AI Service (`/v1/admin/contexts`) with a token that carries `ai:admin`. This token never reaches the browser.
6. The editor names the context in its configuration, and sends this reference with every Quick Action and Review. The AI
   Service reads the context for each call, so the page needs no reload:

   ```ts
   ai: {
     defaultContext: [{ id: 'house-conventions', features: { quickActions: true, review: true } }],
   }
   ```

`ai.review.extraCommands` adds the review **House conventions**. The token of the editor carries
`ai:contexts:house-conventions`, `ai:actions:*`, `ai:reviews:*` and `ai:models:agent`, so a person can use the context, but
cannot change it.

An administrator can also set `autoApply` on a context. The AI Service then adds it to every call of the environment, without
`ai.defaultContext`.

## Update to your setup

- **Your trigger.** Start `ConventionsJob.run()` from a schedule in your backend.
- **Your documents.** Give the job the IDs of the documents that your application keeps in Cloud Services, and leave out
  `backend/src/cloud-services.ts` and `backend/src/documents.ts`.
- **Your agent.** Change the prompts in `backend/src/agent.ts`, and add the tools that your agent already has.
- **Your context.** Change `CONTEXT` in `backend/src/server.ts`. To keep rules that a person wrote, use a second context, and
  name both in `ai.defaultContext`.
- **Your people.** Give each person their own [permissions](https://ckeditor.com/docs/cs/latest/guides/ckeditor-ai/permissions.html)
  in place of `AI_PERMISSIONS` in `backend/src/server.ts`.
- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again. The plugins of CKEditor&nbsp;AI are on the page
  only: they add no content to a document.

## Limits of the example

- The context belongs to the whole environment, so a wrong rule of the agent reaches every person at once. In your application,
  a person may have to approve a new rule before the backend writes it.
- The job removes the prompts of the context, and then adds the new ones. A call between these two steps gets only some of the
  conventions.
- Each start creates the documents again, and empties the context `house-conventions` of your environment.
- The model does not always find the same conventions, or word them in the same way.

## Read more

- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- [Context library](https://ckeditor.com/docs/cs/latest/guides/ckeditor-ai/context-library.html): contexts, prompts, and how a
  call gets them.
- Related sample: in [`coauthor-backend-agents`](../coauthor-backend-agents/README.md), a job edits the live documents, and a
  person reviews the suggestions.
