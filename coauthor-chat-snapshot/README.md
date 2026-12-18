# AI chat with Coauthor: your agent edits a snapshot

An AI chat next to CKEditor&nbsp;5 without real-time collaboration. The browser sends a snapshot of the document with each message.
Your own agent edits the snapshot with the tools of Coauthor, and the person reviews each change in the Proposed changes panel.
Coauthor never writes into the document: the browser applies the changes.

The example follows the [custom chat implementation](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-custom-chat.html)
guide of the Editing Toolkit.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers Comments, Track Changes and the Editing Toolkit.
- **An API key of a model provider:** Anthropic, OpenAI, Google, xAI or Amazon Bedrock.

## Run it

Run the commands in this folder. `.env.example` says where to find each value of `.env`. Most of them are in the
[Customer Portal](https://portal.ckeditor.com/).

```sh
cp .env.example .env    # then fill in your values
npm install
npm run upload-bundle   # once: Coauthor checks the agent's edits with this copy of your editor
npm start
```

Open [http://localhost:3000](http://localhost:3000), and ask in the chat:

_Use our HR data to list the core hours per region, and remove the contractors bullet._

The Proposed changes panel in the chat lists the agent's changes. Click a change to see it in the document, then apply it, suggest
it, or reject it.

## How it works

1. The browser takes a snapshot with `DocumentCompare#makeSnapshot()`, and sends it with the message. You can keep editing
   while the agent works.
2. The backend opens a Coauthor session on the snapshot.
3. Your agent edits the snapshot with the document tools of Coauthor. Coauthor checks each edit against the editor, so the agent
   corrects a rejected edit itself.
4. The backend reads the working copy, closes the session, and returns the working copy.
5. The browser compares the working copy with its snapshot, and shows the differences as proposed changes.

## Update to your setup

- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again.
- **Your systems.** Replace `lookupPolicyFacts` in `backend/src/agent.ts` with the tools that your agent already has.

## Limits of the example

- Every chat turn opens a new session. A turn that only answers a question pays for it too.
- A change can be applied only in the editing session in which its snapshot was taken, so not after a page reload.
- Conversations are kept in memory, and lost when the backend stops.

## Read more

- [Proposing changes](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/compare/editing-toolkit-proposing-changes.html):
  the Proposed changes panel.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related samples: [`coauthor-chat-live`](../coauthor-chat-live) and [`coauthor-chat-live-propose`](../coauthor-chat-live-propose)
  have the same chat on a document with real-time collaboration.
