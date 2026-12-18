# AI chat with Coauthor: your agent edits a snapshot

An AI chat next to CKEditor&nbsp;5. Your own agent reads and edits the open document with the tools of Coauthor. Compare then brings the
agent's changes into the editor, where the person reviews each one in the Proposed changes panel, and applies, suggests or rejects it.

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        direction TB
        Editor["<b>CKEditor 5</b><br/>DocumentCompare snapshot"]
        Review["<b>Chat</b><br/>Proposed changes panel<br/>Apply · Suggest · Reject"]
    end

    subgraph Backend["Your backend"]
        direction TB
        Chat["<b>Chat turn</b><br/>open · read the working copy · close"]
        Agent["<b>Your agent</b><br/>lookupPolicyFacts + document tools"]
        Chat --> Agent
    end

    Coauthor["<b>CKEditor Coauthor</b><br/>Session on the snapshot<br/>(writes nothing to the document)"]

    Editor -- "POST /chat (snapshot + message)" --> Chat
    Chat -- "Snapshot + working copy" --> Review
    Review -- "Applied or suggested changes" --> Editor
    Agent -- "MCP document tools" --> Coauthor
    Chat -- "REST (open / working-copy / close)" --> Coauthor
```

The editor runs without real-time collaboration. The browser sends a snapshot of the document with each message, and Coauthor works on
that snapshot. Coauthor never writes into the document: the browser applies the changes.

The example follows the [custom chat implementation](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-custom-chat.html)
guide of the Editing Toolkit.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers Comments, Track Changes and the Editing Toolkit.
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

3. Upload the editor bundle. Coauthor checks the agent's edits with this copy of the editor. You do this once:

   ```sh
   npm run upload-bundle
   ```

4. Start the example:

   ```sh
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000), and ask in the chat:

   _Use our HR data to list the core hours per region, and remove the contractors bullet._

   The agent looks up the hours, edits a sentence that has a comment, and removes a list item. The Proposed changes panel in the chat
   lists the changes. Click a change to see it in the document, then apply it, suggest it, or reject it.

The switch at the top sets what happens with the agent's changes:

- **Propose** (default): the Proposed changes panel shows them, and you decide on each one.
- **Apply**: they go into the document at once.
- **Suggest**: they go into the document at once, as suggestions.

Suggestions from the agent's changes show an "AI-generated" pill.

To try your own document, click **Edit source** in the toolbar, paste its HTML, and click **Save**.

The page is on port 3000. To use another port, add `PORT` to `.env`.

## One chat turn

1. The browser takes a snapshot with `DocumentCompare#makeSnapshot()`. It sends the snapshot to the backend with the message, the comment
   threads and the suggestions. You can keep editing while the agent works.
2. The backend opens a Coauthor session on the snapshot. Coauthor loads it in the editor bundle, with the comments and suggestions.
3. Your agent runs with its own tools and the document tools of Coauthor. `lookupPolicyFacts` stands in for the systems that your agent
   already reads. Coauthor checks each edit against the editor, so the agent corrects a rejected edit itself. The document never enters
   the conversation: the agent searches and reads what it needs.
4. The backend reads the working copy, closes the session, and returns the working copy with the browser's snapshot. When the agent
   changed nothing, the backend returns only the answer.
5. The browser compares the working copy with its snapshot:
   - **Propose:** `computeChanges()` splits the differences into changes. A `ProposedChangesCollection` holds them, and the controller
     and the view of `ProposedChanges` show them in the chat.
   - **Apply** and **Suggest:** `computePatch()` and `applyPatch()` apply all differences at once.

   Compare merges the changes with the edits that you made while the agent worked.

Each block of the working copy keeps the `data-id` of the snapshot, so Compare matches the blocks one to one.

The browser saves your decision on each proposed change with the conversation. When you open the conversation again from **History**,
the changes that you applied or rejected show that way, and are not offered again.

## The files

| File                                                                          | What it holds                                                                              |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`editor/plugins.ts`](editor/plugins.ts)                                      | The plugins that the browser editor and the editor bundle share                            |
| [`editor/bundle.ts`](editor/bundle.ts)                                        | The editor bundle that `npm run upload-bundle` builds and uploads                          |
| [`frontend/src/main.ts`](frontend/src/main.ts)                                | The editor, its toolbar, and the switch that sets what happens with the agent's changes    |
| [`frontend/src/initialdata.ts`](frontend/src/initialdata.ts)                  | The example document. Its comment threads are in [`comments.ts`](frontend/src/comments.ts) |
| [`frontend/src/chat.ts`](frontend/src/chat.ts)                                | The chat: sends the snapshot, shows the reply and the changes                              |
| [`shared/frontend/editing-toolkit.ts`](../shared/frontend/editing-toolkit.ts) | Compare: the snapshot, the Proposed changes panel, and applying changes at once            |
| [`backend/src/server.ts`](backend/src/server.ts)                              | Starts the example: reads `.env`, picks the model, serves the page                         |
| [`backend/src/app.ts`](backend/src/app.ts)                                    | The HTTP routes of the page: `/config`, `/chat` and the conversations                      |
| [`backend/src/chat.ts`](backend/src/chat.ts)                                  | One turn per message: open a session, run the agent, read the edits, close                 |
| [`backend/src/coauthor.ts`](backend/src/coauthor.ts)                          | The session on the snapshot, and the tools that the agent gets                             |
| [`backend/src/agent.ts`](backend/src/agent.ts)                                | The agent loop, and `lookupPolicyFacts`, a stand-in for the systems your agent reads       |

The assistant panel, the look of the page, the logs, the choice of the model, and the REST and MCP calls to Coauthor come from [`shared/`](../shared),
which all the samples use. The files above hold what this sample does with them.

The agent gets the tools that read, check and edit the document. It gets no `apply` and no `finish`, and the backend token has no
permission to apply, because the browser applies the result.

## Update to your setup

- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`, and its toolbar in `frontend/src/main.ts`. Then give
  `BUNDLE_VERSION` in `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again.
- **Your systems.** Replace `lookupPolicyFacts` in `backend/src/agent.ts` with the tools that your agent already has, and name them
  in `AGENT_INSTRUCTIONS` in the same file.

## Checks

```sh
npm run typecheck
npm test
```

The tests replace the model and the Coauthor session with fakes, so they need no keys.

## Limits of the example

- Every chat turn opens a new session, which loads the editor in Cloud Services. A turn that only answers a question pays for it too.
- A suggestion from the agent's changes carries the name of the person who added it, with an "AI-generated" pill.
- A change can be applied only in the editing session in which its snapshot was taken. After a page reload, a conversation from
  **History** shows its pending changes as outdated.
- Conversations and decisions are kept in memory, and lost when the backend stops.

## Read more

- [Custom chat implementation](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-custom-chat.html):
  the guide that this example follows.
- [Proposing changes](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/compare/editing-toolkit-proposing-changes.html):
  the Proposed changes panel.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related samples: [`coauthor-chat-live`](../coauthor-chat-live) has the same chat on a document with real-time collaboration, and
  [`coauthor-chat-live-propose`](../coauthor-chat-live-propose) adds the Proposed changes panel to it.
