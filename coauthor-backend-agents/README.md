# Backend agents with Coauthor: a job edits live documents, and a person reviews the suggestions later

A job in the backend updates three HR policies that are kept in CKEditor&nbsp;5 with real-time collaboration. Nobody watches the
job. Two agents work on each policy, one after the other: **Policy bot** updates the policy from a short change notice, and
**Compliance check** checks the result against the full regulation. Each edit reaches the live document at once, as a suggestion
of the agent. A person opens the policy later, and accepts or rejects each suggestion.

The example follows the [backend agent workflows](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-backend-agents.html)
guide of the Editing Toolkit.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers Real-time Collaboration, Comments and Track Changes.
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

`npm start` creates the three policies in Cloud Services. Open
[http://localhost:3000/#automations](http://localhost:3000/#automations), and click **Run now**. A run takes about half a minute.
Click **Coauthor** under a result to see each step of the agent.

When the run is done, open **Inbox**, and open a policy. The suggestions of both agents are in the sidebar, with the name of the
agent. Accept or reject each one.

## How it works

1. A trigger starts the job. Here it is the **Run now** button. In your application, it is a trigger in your backend.
2. For each policy, the backend opens a Coauthor session on the live document for the first agent, with the mode `suggest` and
   `applyOn: everyWrite`.
3. The agent edits the policy with the document tools of Coauthor. Each edit that the editor accepts reaches the document at
   once, as a suggestion with the agent's name.
4. The backend closes the session, and opens one for the next agent. That agent reads the policy with the suggestions of the
   first one in it.

The agent cannot leave suggest mode: it gets no `setMode`, `setApplyOn`, `apply` or `finish` tool.

## Update to your setup

- **Your trigger.** Start `PolicyJob.run()` from your own trigger, such as a webhook or a queue.
- **Your documents.** Run the job on the documents that your application keeps in Cloud Services, and leave out
  `backend/src/cloud-services.ts`.
- **Your agents.** Change the prompts in `backend/src/agent.ts`, or add an agent to `AGENTS`.
- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again.

## Limits of the example

- Each run after the first removes the policies in Cloud Services and creates them again. Close the open policies before you run
  the job again.
- The suggestions of the agents carry the agent's name, but no "AI" mark.
- The model does not always find the same things. Compliance check may find nothing to fix in a run.

## Read more

- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related sample: in [`coauthor-chat-live`](../coauthor-chat-live), a person asks the agent in a chat.
