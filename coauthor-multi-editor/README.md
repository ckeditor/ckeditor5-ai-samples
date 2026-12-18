# One AI chat for several editors, with Coauthor

Three CKEditor&nbsp;5 editors with real-time collaboration on one page, and one AI chat for all of them. Each editor has its own
plugins, its own editor bundle and its own document. Together the three documents are one piece of work: a summary, a report and a
data appendix. The editors share one [`Context`](https://ckeditor.com/docs/ckeditor5/latest/features/collaboration/context-and-collaboration-features.html),
so the page has one connection to Cloud Services for all of them.

```mermaid
flowchart LR
    subgraph Page["Browser Page (MultiEditorPage)"]
        direction TB
        Summary["<b>Summary editor</b><br/>summary bundle · RTC channel"]
        Report["<b>Report editor</b><br/>report bundle · RTC channel"]
        Appendix["<b>Data appendix editor</b><br/>appendix bundle · RTC channel"]
        Context["<b>Context</b><br/>one connection · comments · presence list"]
        Assistant["<b>Shared Assistant</b><br/>(MultiEditorAssistant)"]
        Context --- Summary
        Context --- Report
        Context --- Appendix
    end

    subgraph Backend["Backend (server.ts)"]
        direction TB
        Chat["<b>MultiEditorChat</b><br/>history · turn lifecycle"]
        Agent["<b>MultiEditorAgent</b><br/>ToolLoopAgent"]
        Connection["<b>MultiEditorCoauthor</b><br/>backend token · finish · close"]
        Tracker["<b>SessionTracker</b><br/>mode guard · 1 session/editor"]
    end

    Coauthor["<b>CKEditor Coauthor</b><br/>(Cloud Services)"]

    Assistant -- "POST /chat" --> Chat
    Chat --> Agent
    Chat --> Connection
    Agent -- "openSession" --> Tracker
    Tracker -- "MCP (openSession)" --> Coauthor
    Agent -- "MCP (document tools)" --> Coauthor
    Connection -- "REST (tools/finish and close)" --> Coauthor
    Coauthor -- "Real-time collaboration" --> Summary
    Coauthor -- "Real-time collaboration" --> Report
    Coauthor -- "Real-time collaboration" --> Appendix
```

The chat runs your agent with the tools of Coauthor. The agent decides which documents a message is about. For each of them it opens
a Coauthor session with `openSession`, and it names that session in every tool call that reads or edits the document. So one message
can read the report and rewrite the summary. When the agent finishes, the backend applies the edits of each session, as suggestions
or as direct edits. Everyone who has the page open sees them at once.

Every message works in new sessions. No session lives longer than one chat turn.

The example follows the [multiple editors](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-multiple-editors.html)
guide of the Editing Toolkit.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers real-time collaboration, Comments, Track Changes and the Editing Toolkit.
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

3. Upload the editor bundles, one per editor. Cloud Services runs the bundle of an editor for its document, and Coauthor checks and
   applies the agent's edits to that document with it. You do this once, before you open the page for the first time:

   ```sh
   npm run upload-bundle
   ```

4. Start the example:

   ```sh
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000). The first time, each editor creates its document in Cloud Services from the
   example content. After that, it loads the document from Cloud Services.

6. Ask in the chat for a change to one document:

   _Add an APAC row to the revenue table of the report. Take the figures from the data appendix._

   The agent opens a session on the appendix and one on the report, reads the first and edits the second. The new row arrives in the
   Report editor as a suggestion by Alex Kim's assistant. Accept or reject it as you would a colleague's.

7. Ask for something that spans the documents:

   _The summary is out of date. Bring it in line with the report._

   Then ask for something that an editor cannot hold, and see how the agent handles it:

   _Add the revenue table to the summary._

8. Click **Sam Lee** after "Open as" in the sidebar. A second window opens the same documents as another person, and the list at
   the top shows who is on the page. Each person has their own assistant, and the assistants can work at the same time.

The switch at the top sets how the agent's edits arrive, in every editor:

- **Suggest** (default): as suggestions, which people accept or reject.
- **Edit**: as direct edits to the text.

The page is on port 3000. To use another port, add `PORT` to `.env`.

## One context for the editors

`MultiEditorPage` creates one `Context` and passes it to each editor.

- **The context** holds what the editors share: the license key, the token URL and the WebSocket URL, the comments and the list
  of the people on the page. Its plugins (`CloudServices`, `CloudServicesCommentsAdapter`, `CommentsRepository`, `PresenceList`) have one instance for the
  page.
  Its channel, `CONTEXT_CHANNEL_ID`, holds who is on the page, and no document.
- **Each editor** adds what is its own: its plugins, its toolbar, its `collaboration.channelId` (the document) and its
  `cloudServices.bundleVersion`. An editor takes every option that it does not set from the context.

The editor bundles do not change with the context. Cloud Services runs each bundle as one editor on its own.

## One chat turn

1. The browser sends the message, the chosen mode and the editor that the person worked in last to the backend.
2. `MultiEditorCoauthor` signs a backend token for the assistant of that person and the three documents, and connects your agent to
   the MCP server of Coauthor with it. With such a token, the agent gets `openSession`, and every document tool takes a `session`
   argument.
3. `MultiEditorAgent` runs. Its instructions list the editors with a short description and a document ID. For each document that the
   message needs, the agent calls `openSession` and passes the session it gets to the document tools. A message that needs no
   document opens no session.
4. `SessionTracker` stands between the agent and `openSession`. It opens every session in the mode that the person picked, and it
   keeps one session per editor in a turn: a second call for the same document gets the first session again.
5. Each session holds the agent's edits in a working copy. Coauthor checks each edit against the editor bundle of that document, so
   the agent corrects a rejected edit itself. The documents never enter the conversation: the agent searches and reads what it needs.
6. When the agent is done, `MultiEditorCoauthor` calls `tools/finish` on each session that has edits (retrying automatically for
   large edits). Coauthor merges the edits with what other people wrote in the meantime, and real-time collaboration shows them in
   every open editor.
7. The backend closes the sessions, and returns the agent's answer with what happened in each editor.

The reply does not carry the edits: they are in the documents already. Each session is applied on its own. If the edits to one
document cannot be applied, the edits to the others stay, and the chat says which editor failed. If the agent itself fails, the
backend applies nothing.

The next message starts again at step 2. The conversation that the agent gets holds the earlier messages and what happened with the
edits, but no tool calls and no session, so the agent opens new sessions every time.

## The files

| File                                                                  | What it holds                                                                                                                            |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [`editor/editors.ts`](editor/editors.ts)                              | The three editors (title, description, document ID, bundle version, content configuration), and the channel of the context               |
| [`editor/plugins.ts`](editor/plugins.ts)                              | The plugins of each editor, shared by the browser editor and its bundle                                                                  |
| [`editor/bundle.ts`](editor/bundle.ts)                                | The editor bundle that `npm run upload-bundle` builds and uploads, once per editor                                                       |
| [`frontend/src/main.ts`](frontend/src/main.ts)                        | `MultiEditorPage`: creates the context, starts the three editors in it with their toolbars, and starts the assistant                     |
| [`frontend/src/initialdata.ts`](frontend/src/initialdata.ts)          | The example content of the three documents                                                                                               |
| [`frontend/src/chat.ts`](frontend/src/chat.ts)                        | `MultiEditorAssistant`: sends the message, the mode and the editor that the person worked in last, and shows the reply and the history   |
| [`frontend/src/api.ts`](frontend/src/api.ts)                          | The calls to the backend (`getPageConfig`, `sendMessage`), and their types                                                               |
| [`backend/src/server.ts`](backend/src/server.ts)                      | Starts the example, names the people, and has the `/chat` route. The `/config`, `/token` and `/conversations` routes come from `shared/` |
| [`backend/src/chat.ts`](backend/src/chat.ts)                          | `MultiEditorChat`: one turn per message, and the conversations of each person                                                            |
| [`backend/src/coauthor.ts`](backend/src/coauthor.ts)                  | `MultiEditorCoauthor` and `SessionTracker`: the backend token, the tools of the agent, one session per editor, and the apply             |
| [`backend/src/agent.ts`](backend/src/agent.ts)                        | `MultiEditorAgent`: the agent loop, and the instructions that list the editors                                                           |
| [`backend/src/types.ts`](backend/src/types.ts)                        | The schema of the request, and the types of the answer                                                                                   |
| [`shared/backend/editor-token.ts`](../shared/backend/editor-token.ts) | The token of the editor in the browser, for real-time collaboration                                                                      |

The look of the page, the assistant panel, the conversations, the choice of the model, and the REST and MCP calls to Coauthor come
from [`shared/`](../shared), which all the samples use. The files above hold what this sample does with them.

The agent gets `openSession` and `COAUTHOR_DOCUMENT_TOOLS` (the tools that read, check and edit a document). The backend keeps
`apply` and `finish` to itself, and the agent cannot change the mode that the person picked. Coauthor refuses comments while a
session holds unapplied edits, so the agent gets no tool that writes comments.

## Update to your setup

- **Your editors.** `editor/editors.ts` lists the editors, and `editor/plugins.ts` has the plugins of each. To change an editor,
  change its plugins, give it a new `bundleVersion`, and run `npm run upload-bundle` again. A document that is open in Cloud Services
  accepts only editors with the bundle version that it started with, so also give the editor a new `documentId`. To add an editor,
  add it to `EDITORS` and `EDITOR_CONFIGS` in `editor/editors.ts`, to `EDITOR_PLUGINS` in `editor/plugins.ts`, to `TOOLBARS` in
  `frontend/src/main.ts`, and to `initialData` in `frontend/src/initialdata.ts`.
- **Your documents.** The example works on three fixed documents. In your application, the browser names the documents that the
  person has open, and the backend checks that the person may edit them before it puts them into the backend token.
- **Your users.** The example has three people, `USERS` in `backend/src/server.ts`, and the page names one of them with `?user=`. In
  your application, the backend takes the person from its sign-in, and `signEditorToken()` in
  [`shared/backend/editor-token.ts`](../shared/backend/editor-token.ts) signs the token for them.
- **Your systems.** Add the tools that your agent already has to `tools` in `backend/src/agent.ts`. They run in the same loop as the
  tools of Coauthor.

To start again from the example content, give each `documentId` a new value.

## Checks

```sh
npm run typecheck
npm test
```

The tests replace the model and Coauthor with fakes, so they need no keys.

## Limits of the example

- The agent works on a document only while someone has it open. The editors have different bundles, and one backend token names one
  bundle version at most, so Coauthor cannot start a document that nobody has open: `openSession` then asks the agent to have the
  person open it. The chat is on the page that has all three open, so this does not happen here. An agent that works without the page
  needs one token per bundle version, with `auth.toolkit.bundleVersion`.
- A turn has one session per editor. The agent cannot apply a part of its work and go on in a new session within the same message.
- The backend reads the session ID from the answer of `openSession`, which is a text for the agent.
- The page locks the chat of a person until the reply arrives. A second window of the same person is not locked, and can start
  another turn.
- The reply is not streamed. A message that edits several documents takes longer, and the chat shows only "Working" until it is
  done.
- The page and the backend trust the person that `?user=` names. Anyone who opens the page can act as any of the example people.
- Conversations are kept in memory, and lost when the backend stops.

## Read more

- [Multiple editors](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-multiple-editors.html):
  the guide that this example follows.
- [Using context with collaboration features](https://ckeditor.com/docs/ckeditor5/latest/features/collaboration/context-and-collaboration-features.html):
  one `Context` for several editors.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related sample: [`coauthor-chat-live`](../coauthor-chat-live) has the same chat for one editor and one document.
