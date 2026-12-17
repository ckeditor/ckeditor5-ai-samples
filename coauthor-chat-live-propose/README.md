# AI chat with Coauthor: you review the agent's changes to a live document

An AI chat next to CKEditor&nbsp;5 with real-time collaboration. Several people work on one document at the same time, and each of them
has their own assistant: your agent, which reads and edits the document with the tools of Coauthor. The agent's edits do not go into the
document. The person who asked reviews them in the chat, in the Proposed changes panel, and applies, suggests or rejects each one. What
they apply goes into their editor, and real-time collaboration sends it to everyone else.

```mermaid
flowchart LR
    subgraph Browser["Browser (per user)"]
        direction TB
        Editor["<b>RTC Live Editor</b><br/>DocumentCompare snapshot"]
        Review["<b>ProposedChanges Panel</b><br/>(ProposeChat)<br/>Apply · Suggest · Reject"]
    end

    subgraph Backend["Your Backend"]
        direction TB
        Chat["<b>ProposeChatService</b><br/>Conversations & review states"]
        Agent["<b>PolicyChatAgent</b><br/>ToolLoopAgent + lookupPolicyFacts"]
        Sessions["<b>CoauthorSnapshotSessions</b><br/>open · readEdits · close"]
        Chat --> Agent
        Chat --> Sessions
    end

    Coauthor["<b>CKEditor Coauthor</b><br/>Snapshot MCP session<br/>(no apply on server)"]
    RTC["<b>Cloud Services RTC</b><br/>Broadcasts only what<br/>the user accepts"]

    Editor -- "POST /chat (snapshot + prompt)" --> Chat
    Chat -- "{ snapshot, modifiedHtml }" --> Review
    Review -- "Accepted / suggested edits" --> Editor
    Editor <-- "Real-time sync" --> RTC
    Agent -- "MCP document tools" --> Coauthor
    Sessions -- "REST (open / working-copy / close)" --> Coauthor
```

The document lives in Cloud Services. The browser sends a snapshot of it with each message, and Coauthor works on that snapshot.
Coauthor never writes into the document, and the backend applies nothing.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers real-time collaboration, Comments, Track Changes and the Editing Toolkit.
- **An API key of a model provider:** Anthropic, OpenAI, Google, xAI or Amazon Bedrock.

## Run it

1. Copy `.env.example` to `.env`, and fill in your values. `.env.example` says where to find each one in the
   [Customer Portal](https://portal.ckeditor.com/).

2. Install the packages:

   ```sh
   npm install
   ```

3. Upload the editor bundle. Cloud Services runs this copy of the editor for the document, and Coauthor checks the agent's edits with
   it. You do this once, before you open the page for the first time:

   ```sh
   npm run upload-bundle
   ```

4. Start the example:

   ```sh
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000). The first time, the editor creates the document in Cloud Services from the
   example content. After that, it loads the document from Cloud Services.

6. Click **Sam Lee** in the sidebar, after "Open as". A second window opens the same document as another person, and the list at the
   top shows who has it open.

7. As Alex Kim, ask in the chat:

   _Use our HR data to list the core hours per region, and remove the contractors bullet._

   The agent looks up the hours and edits its copy of the document. The Proposed changes panel in the chat lists the changes. The
   document does not change, and Sam Lee sees nothing yet.

8. Click a change to see it in the document, then apply it, suggest it, or reject it. A change that you apply or suggest shows in the
   window of Sam Lee at once. A suggestion from the agent's changes shows an "AI-generated" pill.

Each person has their own chat. You can type in the document while an assistant works, and so can the others.

## One chat turn

1. The browser takes a snapshot with `DocumentCompare#makeSnapshot()`. It sends the snapshot to the backend with the message, the comment
   threads and the suggestions. Everyone can keep editing while the agent works.
2. `ProposeChatService` asks `CoauthorSnapshotSessions` to open a Coauthor session on the snapshot. Coauthor loads it in the editor
   bundle, with the comments and suggestions.
3. `PolicyChatAgent` runs with its own tools (`lookupPolicyFacts`) and the document tools of Coauthor. Coauthor checks each edit against
   the editor, so the agent corrects a rejected edit itself. The document never enters the conversation: the agent searches and reads what
   it needs.
4. `ProposeChatService` reads the working copy with `GET …/working-copy`, closes the session without an apply, and returns the working
   copy with the browser's snapshot.
5. `ProposeChat` compares the working copy with its snapshot. `computeChanges()` splits the differences into changes. A
   `ProposedChangesCollection` holds them, and the controller and view of `ProposedChanges` show them in the chat.
6. The person applies, suggests or rejects each change in their editor. Compare merges a change with the edits that people made since
   the snapshot, and real-time collaboration sends it to every open editor.

The working copy never goes back to the backend or to Coauthor. The backend token has no `sessions:apply` permission.

The session is on the snapshot (`target.type: 'snapshot'`), not on the document in Cloud Services (`target.type: 'live'`). Compare
matches the blocks of the working copy with the blocks of the snapshot by their `data-id`. The editor gives each block a new `data-id`
every time it takes a snapshot, and real-time collaboration does not send these IDs. A session on the live document takes its own copy
of the document, so its working copy has other `data-id`s than the snapshot of the browser. It can also start from a later version of
the document, when someone typed in between. A session on the snapshot has neither problem: each block of the working copy keeps the
`data-id` of the snapshot, and the snapshot names the version of the document that the changes start from.

The browser saves your decision on each proposed change with `ReviewStateSaver`. When you open the conversation again from **History**,
the changes that you applied or rejected show that way, and are not offered again.

## The files

| File                                                                                  | What it holds                                                                                         |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [`editor/plugins.ts`](editor/plugins.ts)                                              | The shared content and RTC plugins for the browser editor and the editor bundle                       |
| [`editor/bundle.ts`](editor/bundle.ts)                                                | The editor bundle that `npm run upload-bundle` builds and uploads                                     |
| [`frontend/src/main.ts`](frontend/src/main.ts)                                        | The RTC editor with the Proposed changes UI, presence list, and user switcher                         |
| [`frontend/src/chat.ts`](frontend/src/chat.ts)                                        | `ProposeChat`: sends snapshots, renders proposed changes, and saves review decisions                  |
| [`frontend/src/api.ts`](frontend/src/api.ts)                                          | Typed requests for `/config`, `/chat`, and review persistence                                         |
| [`backend/src/server.ts`](backend/src/server.ts)                                      | Composition root and HTTP routes (`/config`, `/token`, `/conversations`, `/chat`, and review updates) |
| [`backend/src/chat.ts`](backend/src/chat.ts)                                          | `ProposeChatService`: runs snapshot turns, returns proposals without applying, and stores reviews     |
| [`backend/src/agent.ts`](backend/src/agent.ts)                                        | `PolicyChatAgent`: `ToolLoopAgent` with `lookupPolicyFacts` and Coauthor document tools               |
| [`backend/src/types.ts`](backend/src/types.ts)                                        | Request validation schemas and response types                                                         |
| [`shared/backend/coauthor-snapshot.ts`](../shared/backend/coauthor-snapshot.ts)       | `CoauthorSnapshotSessions`: snapshot session lifecycle (`open`, `readEdits`, `close`)                 |
| [`shared/backend/conversations.ts`](../shared/backend/conversations.ts)               | `ConversationStore` and model message history formatting                                              |
| [`shared/backend/routes.ts`](../shared/backend/routes.ts)                             | Shared `/config`, `/token`, and `/conversations` route helpers                                        |
| [`shared/backend/editor-token.ts`](../shared/backend/editor-token.ts)                 | Signs editor tokens for real-time collaboration                                                       |
| [`shared/frontend/editing-toolkit.ts`](../shared/frontend/editing-toolkit.ts)         | `DocumentCompare` snapshots, `ProposedChanges` review UI, and `ReviewStateSaver`                      |
| [`shared/frontend/conversation-client.ts`](../shared/frontend/conversation-client.ts) | `ConversationClient`: browser client and history adapter for `/conversations`                         |

The look of the page, the assistant panel, editor presets, model setup, and the REST and MCP calls to Coauthor come from
[`shared/`](../shared), which all the samples use.

The agent gets the tools that read, check and edit the document. The backend keeps `apply` and `finish` to itself, and never calls
them, because the person applies the result in their editor.

## Update to your setup

- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in `editor/bundle-version.ts` a new
  value, and run `npm run upload-bundle` again. A document that is open in Cloud Services accepts only editors with the bundle version
  that it started with, so also give `DOCUMENT_ID` in `backend/src/server.ts` a new value.
- **Your documents.** The example works on one document, `DOCUMENT_ID` in `backend/src/server.ts`. In your application, the browser
  names the document that the person has open, and the backend checks that the person may edit it.
- **Your users.** The example has three people, `USERS` in `backend/src/server.ts`, and the page names one of them with `?user=`. In
  your application, the backend takes the person from its sign-in, and `signEditorToken()` in
  [`shared/backend/editor-token.ts`](../shared/backend/editor-token.ts) signs the token for them.
- **Your systems.** Replace `lookupPolicyFacts` in `backend/src/agent.ts` with the tools that your agent already has.

To start again from the example content, give `DOCUMENT_ID` a new value.

## Checks

```sh
npm run typecheck
npm test
```

The tests replace the model and the Coauthor session with fakes, so they need no keys.

## Limits of the example

- Every chat turn opens a new session, which loads the editor in Cloud Services. A turn that only answers a question pays for it too.
- The agent works on the document as it was when the person sent the message. It does not see what other people write while it works.
  Compare merges its changes with those edits when the person applies them.
- A change that the person applies or suggests carries the name of that person, not of the assistant. A suggestion shows an
  "AI-generated" pill.
- The proposed changes of a person show only in the chat of that person. Other people see a change when it is applied or suggested.
- A change can be applied only in the collaboration session in which its snapshot was taken. When Cloud Services has ended that
  session, for example after everyone closed the document, a conversation from **History** shows its pending changes as outdated.
- The page trusts the person that `?user=` names. Anyone who opens the page can act as any of the example people.
- Conversations and decisions are kept in memory, and lost when the backend stops.
