# AI chat with Coauthor: your agent edits the live document

An AI chat next to CKEditor&nbsp;5 with real-time collaboration. Several people work on one document at the same time, and each of them
has their own assistant: your agent, which reads and edits the document with the tools of Coauthor. When an assistant finishes, the
backend applies all of its edits in one step, as suggestions or as direct edits. Everyone who has the document open sees them at once,
next to their own edits.

```mermaid
flowchart LR
    subgraph Browser["Browser (per person)"]
        direction TB
        Editor["<b>CKEditor 5</b><br/>Real-time collaboration"]
        Assistant["<b>Chat</b><br/>Suggest · Edit"]
    end

    subgraph Backend["Your backend"]
        direction TB
        Chat["<b>Chat turn</b><br/>open · apply · close"]
        Agent["<b>Your agent</b><br/>lookupPolicyFacts + document tools"]
        Chat --> Agent
    end

    Cloud["<b>Cloud Services and CKEditor Coauthor</b><br/>The live document<br/>Session with applyOn: request"]

    Editor <-- "Real-time collaboration" --> Cloud
    Assistant -- "POST /chat (message + mode)" --> Chat
    Chat -- "The answer" --> Assistant
    Agent -- "MCP document tools" --> Cloud
    Chat -- "REST (open / apply / close)" --> Cloud
```

The document lives in Cloud Services. Coauthor works on that document, not on a copy from the browser.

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

3. Upload the editor bundle. Cloud Services runs this copy of the editor for the document, and Coauthor checks and applies the agent's
   edits with it. You do this once, before you open the page for the first time:

   ```sh
   npm run upload-bundle
   ```

4. Start the example:

   ```sh
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000). The first time, the editor creates the document in Cloud Services from the
   example content. After that, it loads the document from Cloud Services.

6. Ask in the chat:

   _Use our HR data to list the core hours per region, and remove the contractors bullet._

   The agent looks up the hours and edits the document. Its edits arrive in the editor as suggestions by Alex Kim's assistant. Accept
   or reject them as you would a colleague's.

7. Click **Sam Lee** in the sidebar, after "Open as". A second window opens the same document as another person, and the list at the
   top shows who has it open. Ask each assistant for something, at the same time:

   - As Alex Kim: _Add a Finance row to the table, with the remote days and approval from our HR data._
   - As Sam Lee: _Add a bullet to the eligibility list about part-time employees, based on our HR data._

   Both assistants edit the document at once, and both windows show the suggestions of both.

The switch at the top sets how the agent's edits arrive:

- **Suggest** (default): as suggestions, which people accept or reject.
- **Edit**: as direct edits to the text.

The page is on port 3000. To use another port, add `PORT` to `.env`.

## One chat turn

1. The browser sends the message, the chosen mode and the ID of the person to the backend.
2. The backend opens a Coauthor session on the document for the assistant of that person, in that mode. With `applyOn: request`, the
   session holds the agent's edits in a working copy until the backend applies them. Coauthor keeps one open session per assistant and
   document, so the assistants of several people work at the same time.
3. Your agent runs with its own tools and the document tools of Coauthor. `lookupPolicyFacts` stands in for the systems that your agent
   already reads. Coauthor checks each edit against the editor, so the agent corrects a rejected edit itself. The document never enters
   the conversation: the agent searches and reads what it needs.
4. When the agent is done, the backend applies its edits in one call, `POST …/apply`. Coauthor merges them with what other people wrote
   in the meantime, and real-time collaboration shows them in every open editor. When the agent changed nothing, the backend skips the
   call.
5. The backend closes the session, and returns the agent's answer.

The reply does not carry the edits: they are in the document already. If the agent fails, the backend applies nothing.

## The files

| File                                                                  | What it holds                                                                                         |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [`editor/plugins.ts`](editor/plugins.ts)                              | The plugins that the browser editor and the editor bundle share                                       |
| [`editor/bundle.ts`](editor/bundle.ts)                                | The editor bundle that `npm run upload-bundle` builds and uploads                                     |
| [`frontend/src/main.ts`](frontend/src/main.ts)                        | The editor and its toolbar, connected to the document in Cloud Services                               |
| [`frontend/src/initialdata.ts`](frontend/src/initialdata.ts)          | The example content of the document                                                                   |
| [`frontend/src/chat.ts`](frontend/src/chat.ts)                        | The chat: sends the message and the mode, shows the reply                                             |
| [`backend/src/server.ts`](backend/src/server.ts)                      | Starts the example: reads `.env`, picks the model, serves the page, names the document and the people |
| [`backend/src/app.ts`](backend/src/app.ts)                            | The HTTP routes of the page: `/config`, `/token`, `/chat` and the conversations                       |
| [`backend/src/chat.ts`](backend/src/chat.ts)                          | One turn per message: open a session, run the agent, apply its edits, close                           |
| [`backend/src/coauthor.ts`](backend/src/coauthor.ts)                  | The session on the live document, and the tools that the agent gets                                   |
| [`backend/src/agent.ts`](backend/src/agent.ts)                        | The agent loop, and `lookupPolicyFacts`, a stand-in for the systems your agent reads                  |
| [`shared/backend/editor-token.ts`](../shared/backend/editor-token.ts) | The token of the editor in the browser, for real-time collaboration                                   |

The assistant panel, the look of the page, the logs, the choice of the model, and the REST and MCP calls to Coauthor come from [`shared/`](../shared),
which all the samples use. The files above hold what this sample does with them.

The agent gets the tools that read, check and edit the document. It gets no `apply` and no `finish`, because the backend applies the
edits, and it cannot change the mode that the person picked. Coauthor refuses comments while a session holds unapplied edits, so the agent gets no tool that
writes comments.

## Update to your setup

- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`, and its toolbar in `frontend/src/main.ts`. Then give
  `BUNDLE_VERSION` in `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again. A document that is open in Cloud Services accepts only editors with the bundle version
  that it started with, so also give `DOCUMENT_ID` in `backend/src/server.ts` a new value.
- **Your documents.** The example works on one document, `DOCUMENT_ID` in `backend/src/server.ts`. In your application, the browser
  names the document that the person has open, and the backend checks that the person may edit it.
- **Your users.** The example has three people, `USERS` in `backend/src/server.ts`, and the page names one of them with `?user=`. In
  your application, the backend takes the person from its sign-in, and `signEditorToken()` in
  [`shared/backend/editor-token.ts`](../shared/backend/editor-token.ts) signs the token for them.
- **Your systems.** Replace `lookupPolicyFacts` in `backend/src/agent.ts` with the tools that your agent already has, and name them
  in `AGENT_INSTRUCTIONS` in the same file.

To start again from the example content, give `DOCUMENT_ID` a new value.

## Checks

```sh
npm run typecheck
npm test
```

The tests replace the model and the Coauthor session with fakes, so they need no keys.

## Limits of the example

- Every chat turn opens a new session. A turn that only answers a question pays for it too.
- Each person has one assistant at work at a time. The chat is locked until the reply arrives. A message from a second window of the
  same person fails while their assistant still works.
- One `apply` writes a change of up to about 38,000 characters. Coauthor writes a longer one, such as the translation of a long
  document, in portions: the first call answers `409 apply-unfinished`, and your backend sends the same call again while it writes
  blocks. The example reports the error instead. `applySession()` in
  [`shared/backend/coauthor-rest.ts`](../shared/backend/coauthor-rest.ts) sends the call again for you.
- The page and the backend trust the person that `?user=` names. Anyone who opens the page can act as any of the example people.
- Conversations are kept in memory, and lost when the backend stops.

## Read more

- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server, with and without real-time collaboration.
- Related samples: [`coauthor-chat-snapshot`](../coauthor-chat-snapshot) has the same chat without real-time collaboration, and
  [`coauthor-chat-live-propose`](../coauthor-chat-live-propose) lets the person review the changes before they reach the others.
