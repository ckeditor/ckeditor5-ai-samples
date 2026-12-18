# One AI chat for several editors, with Coauthor

Three CKEditor&nbsp;5 editors with real-time collaboration on one page, and one AI chat for all of them. Each editor has its own
plugins, its own editor bundle and its own document. Your agent decides which documents a message is about, and opens a Coauthor
session on each of them. So one message can read the report and rewrite the summary.

The example follows the [multiple editors](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-multiple-editors.html)
guide of the Editing Toolkit.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers real-time collaboration, Comments, Track Changes and the Editing Toolkit.
- **An API key of a model provider:** Anthropic, OpenAI, Google, xAI or Amazon Bedrock.

## Run it

Run the commands in this folder. `.env.example` says where to find each value of `.env`. Most of them are in the
[Customer Portal](https://portal.ckeditor.com/).

```sh
cp .env.example .env    # then fill in your values
npm install
npm run upload-bundle   # once: one bundle per editor
npm start
```

Open [http://localhost:3000](http://localhost:3000), and ask in the chat:

_Add an APAC row to the revenue table of the report. Take the figures from the data appendix._

The agent reads the appendix and edits the report. The new row arrives in the Report editor as a suggestion by Alex Kim's
assistant. Then ask for something that an editor cannot hold, and see how the agent handles it:

_Add the revenue table to the summary._

## How it works

1. The browser sends the message and the chosen mode, **Suggest** or **Edit**.
2. The backend signs a token for the three documents, and connects your agent to the MCP server of Coauthor. With such a token,
   the agent gets the `openSession` tool, and every document tool takes a `session` argument.
3. The agent calls `openSession` for each document that the message needs. `SessionTracker` keeps one session per editor in a
   turn.
4. Coauthor checks each edit against the editor bundle of that document, so the agent corrects a rejected edit itself.
5. When the agent is done, the backend applies the edits of each session, and closes the sessions. If one editor fails, the
   edits to the others stay.

The editors share one [`Context`](https://ckeditor.com/docs/ckeditor5/latest/features/collaboration/context-and-collaboration-features.html),
so the page has one connection to Cloud Services for all of them.

## Update to your setup

- **Your editors.** `editor/editors.ts` lists the editors, and `editor/plugins.ts` has the plugins of each. After a change, give
  the editor a new `bundleVersion` and a new `documentId`, and run `npm run upload-bundle` again.
- **Your users.** The example trusts the person that `?user=` names. In your application, the backend takes the person from
  its sign-in, and checks that the person may edit the document.
- **Your systems.** Add the tools that your agent already has to `tools` in `backend/src/agent.ts`.

## Limits of the example

- The agent works on a document only while someone has it open: the editors have different bundles, and one backend token names
  one bundle version at most.
- A turn has one session per editor.
- The reply is not streamed. The chat shows only "Working" until it is done.
- Conversations are kept in memory, and lost when the backend stops.

## Read more

- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related sample: [`coauthor-chat-live`](../coauthor-chat-live/README.md) has the same chat for one editor and one document.
