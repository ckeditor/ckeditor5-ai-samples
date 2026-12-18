# Backend agents with Coauthor: a job edits live documents, and a person reviews the suggestions later

A made-up HR workspace keeps its policies in CKEditor&nbsp;5 with real-time collaboration. A new law takes effect, and a job in the
backend updates every policy for it. Nobody watches the job. Two agents work on each policy, one after the other:

- **Policy bot** updates the policy from a short change notice of the legal team.
- **Compliance check** reads the policy with the suggestions of Policy bot, checks it against the full regulation, and fixes what
  Policy bot missed. The regulation has one requirement more than the change notice: the right to disconnect.

Each agent works in its own Coauthor session on the live document, in suggest mode, as a named actor. Every edit that the editor
accepts reaches the document at once, as a suggestion of the agent. A person opens the policy later from the inbox, and accepts or
rejects each suggestion.

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        direction TB
        Automations["<b>Automations</b><br/>Run now · the steps of each agent"]
        Inbox["<b>Inbox and policy editor</b><br/>Accept or reject each suggestion"]
    end

    subgraph Backend["Your backend"]
        direction TB
        Job["<b>PolicyJob</b><br/>For each policy and agent:<br/>open · run · close"]
        Bot["<b>Policy bot</b><br/>The change notice"]
        Check["<b>Compliance check</b><br/>The full regulation"]
        Job --> Bot
        Job --> Check
    end

    Cloud["<b>Cloud Services and CKEditor Coauthor</b><br/>Three live policies<br/>Sessions in suggest mode, applyOn: everyWrite"]

    Automations -- "POST /job/run" --> Job
    Job -- "GET /job/events (the run, as server-sent events)" --> Automations
    Job -- "REST (create the policies, open and close the sessions)" --> Cloud
    Bot -- "MCP document tools" --> Cloud
    Check -- "MCP document tools" --> Cloud
    Cloud -- "Real-time collaboration" --> Inbox
```

The example follows the [backend agent workflows](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-backend-agents.html)
guide of the Editing Toolkit.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers Real-time Collaboration, Comments and Track Changes.
- **An API key of a model provider:** Anthropic, OpenAI, Google, xAI or Amazon Bedrock.

## Run it

Run the commands in this folder.

1. Copy `.env.example` to `.env`, and fill in your values. `.env.example` says where to find each one. Most of them are in the
   [Customer Portal](https://portal.ckeditor.com/).

   ```sh
   cp .env.example .env
   ```

2. Install the packages:

   ```sh
   npm install
   ```

3. Upload the editor bundle. Cloud Services loads the policies with this copy of the editor, and Coauthor checks the agents' edits
   with it. You do this once:

   ```sh
   npm run upload-bundle
   ```

4. Start the example:

   ```sh
   npm start
   ```

   The backend creates the three policies in Cloud Services from [`backend/src/documents.ts`](backend/src/documents.ts). Their IDs
   start with `DOCUMENT_PREFIX` from `.env`, `coauthor-backend-agents-1` by default, so the example leaves other documents in the
   environment as they are.

5. Open [http://localhost:3000/#automations](http://localhost:3000/#automations). The page is Maria Novak's, the HR lead. To open
   it as Alex Kim, use [http://localhost:3000/?user=alex#automations](http://localhost:3000/?user=alex#automations).

6. Click **Run now**. The columns of Policy bot and Compliance check change while the agents work. A run takes about half a minute.
   Click **Coauthor** under a result to see each step of the agent, and whether the editor let each write through.

7. When the run is done, open **Inbox**. It lists the policies with suggestions. Open one: the suggestions of both agents are in
   the sidebar, with the name of the agent. Accept or reject each one.

You can also open a policy while the agents work. Their suggestions appear in it as they write. The first run after a start
uses the policies that the start created, so a policy that you opened before **Run now** stays connected.

**Run again** creates the policies again from their first text, and runs the agents on them. A new start of the example creates
the policies again too.

The page is on port 3000. To use another port, add `PORT` to `.env`.

## How a job runs

1. **Trigger.** In the example, the **Run now** button starts the job (`POST /job/run`). In your application, a trigger in your
   backend starts it, such as a change notice from your legal team.
2. **Backend: create the policies.** The backend creates the policies in Cloud Services from their first text, with the REST API
   and the API secret. The first run after a start uses the policies that the start created. In your application, the documents
   are there already.
3. **Backend: open a session** for the first agent on each policy. The target is the live document. The actor is the agent, so
   its suggestions carry the agent's name. The mode is `suggest`, so every edit becomes a suggestion. `applyOn` is `everyWrite`,
   so the backend has nothing to apply. The backend token allows `sessions:open`, `sessions:read`, `sessions:apply` and `sessions:close`.
4. **Agent: work.** The backend starts the agent with the session token, which works for this session only. The agent has its own
   prompt, and the document tools of Coauthor. It reads the policy and edits it. Coauthor checks each edit against the editor and
   explains what it refuses.
5. **Coauthor: write.** Each accepted edit reaches the document at once, as a suggestion of the agent. Every open editor shows it
   through real-time collaboration.
6. **Backend: close the session**, and open one for the next agent on the same policy.
7. **The next agent** reads the policy with the suggestions of the first one in it, and fixes what the first agent missed. Its
   suggestions reach the document in the same way.
8. **A person reviews.** The inbox lists the policies with suggestions. The person accepts or rejects each one in the editor.

The three policies run side by side. On each policy, the agents run one after the other.

The agent cannot leave suggest mode: the backend sets it when it opens the session, and the agent gets no `setMode`, `setApplyOn`,
`apply` or `finish` tool.

## The files

| File                                                             | What it holds                                                                                                                                |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [`backend/src/job.ts`](backend/src/job.ts)                       | `PolicyJob`: one run creates the policies, then for each policy and each agent opens a session, runs the agent, and closes the session       |
| [`backend/src/agent.ts`](backend/src/agent.ts)                   | The two agents and their prompts, and `PolicyAgent`, the agent loop                                                                          |
| [`backend/src/cloud-services.ts`](backend/src/cloud-services.ts) | `PolicyStore`: creates the policies in Cloud Services before a run                                                                           |
| [`backend/src/documents.ts`](backend/src/documents.ts)           | The policies, the change notice and the regulation                                                                                           |
| [`backend/src/steps.ts`](backend/src/steps.ts)                   | The steps of an agent, and the run sent to the page as server-sent events                                                                    |
| [`backend/src/server.ts`](backend/src/server.ts)                 | The people, the setup with the Coauthor sessions, and the HTTP routes of the page: `/config`, `/token`, `/job`, `/job/events` and `/job/run` |
| [`frontend/src/main.ts`](frontend/src/main.ts)                   | The workspace: Automations, Inbox and the policies                                                                                           |
| [`frontend/src/policy-editor.ts`](frontend/src/policy-editor.ts) | The editor on a live policy, and who has the policy open                                                                                     |
| [`frontend/src/styles.css`](frontend/src/styles.css)             | What the page adds to the look of the samples: the views, the run of the job, and a policy with its suggestions                              |
| [`editor/plugins.ts`](editor/plugins.ts)                         | The plugins that the browser editor and the editor bundle share                                                                              |
| [`editor/bundle.ts`](editor/bundle.ts)                           | The editor bundle that `npm run upload-bundle` builds and uploads                                                                            |

The logs, the choice of the model, the editor token, the `/config` and `/token` routes, the Coauthor sessions
(`CoauthorLiveSessions`), the signed calls to the REST API of Cloud Services, the editor plugins, and the look of the page come
from [`shared/`](../shared), which all the samples use. The files above hold what this sample does with them.

Two parts differ from the other samples on purpose:

- **The sessions.** One backend token covers every policy of the job (`documentIds`), and each write of an agent reaches the
  policy at once (`applyOn: 'everyWrite'`), so the suggestions appear while the agents work. The other live samples hold the
  edits until the backend applies them.
- **The steps.** There is no chat: the page shows the steps of each agent in the run of the job, with the look of the step
  timeline of the assistant panel. Every page follows the same run, so `backend/src/steps.ts` sends the whole run to each page.

## Update to your setup

- **Your trigger.** Start `PolicyJob.run()` from your own trigger, such as a webhook or a queue, not from a button.
- **Your documents.** Run the job on the documents that your application keeps in Cloud Services, and leave out
  `backend/src/cloud-services.ts`.
- **Your agents.** Change the prompts in `backend/src/agent.ts`, or add an agent to `AGENTS`. Add the tools that your agents
  already have to `tools` in the same file.
- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again.

## Checks

```sh
npm run typecheck
npm test
```

The tests replace the model, Cloud Services and the Coauthor sessions with fakes, so they need no keys.
`backend/test/job.test.ts` covers a run of both agents on every policy, a failed agent, an agent that stops without an answer,
a run whose policies cannot be created, the first run after a start, the routes of the page and its live updates, the prompts
of the agents, and the steps.

## Limits of the example

- The run is kept in memory. A stop of the backend loses it, and a new start creates the policies again.
- Each run after the first removes the policies in Cloud Services and creates them again. Close the open policies before you run
  the job again.
- The page counts the suggestions of the last run. It does not count what the person accepted or rejected since.
- The suggestions of the agents carry the agent's name, but no "AI" mark: Coauthor writes them without it.
- The model does not always find the same things. Compliance check may find nothing to fix in a run.

## Read more

- [Backend agent workflows](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-backend-agents.html):
  the guide that this example follows.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related sample: in [`coauthor-chat-live`](../coauthor-chat-live), a person asks the agent in a chat, and the backend applies the
  edits when the agent is done.
