# AI chat with Coauthor: you review the agent's changes to a live document

An AI chat next to CKEditor&nbsp;5 with real-time collaboration. Several people work on one document, and each of them has their
own assistant. The agent's edits do not go into the document. The person who asked reviews them in the Proposed changes panel,
and applies, suggests or rejects each one. What they apply goes into their editor, and real-time collaboration sends it to
everyone else.

The example follows the [private AI drafts](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-live-chat-proposed-changes.html)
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
npm run upload-bundle   # once: Cloud Services and Coauthor run this copy of your editor
npm start
```

Open [http://localhost:3000](http://localhost:3000). Click **Sam Lee** in the sidebar, after "Open as", to open the same document
as another person in a second window. Then, as Alex Kim, ask in the chat:

_Use our HR data to list the core hours per region, and remove the contractors bullet._

The Proposed changes panel in the chat lists the changes. The document does not change, and Sam Lee sees nothing yet. Apply or
suggest a change: it shows in the window of Sam Lee at once.

## How it works

1. The browser takes a snapshot with `DocumentCompare#makeSnapshot()`, and sends it with the message. Everyone can keep editing
   while the agent works.
2. The backend opens a Coauthor session on the snapshot (`target.type: 'snapshot'`), not on the document in Cloud Services.
3. Your agent edits the snapshot with the document tools of Coauthor.
4. The backend reads the working copy, and closes the session without an apply.
5. The browser compares the working copy with its snapshot, and shows the differences in the Proposed changes panel.
6. The person applies, suggests or rejects each change. Real-time collaboration sends an applied change to every open editor.

## Update to your setup

- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` and `DOCUMENT_ID` in `backend/src/server.ts` new values, and run `npm run upload-bundle` again.
- **Your users.** The example trusts the person that `?user=` names. In your application, the backend takes the person from
  its sign-in, and checks that the person may edit the document.
- **Your systems.** Replace `lookupPolicyFacts` in `backend/src/agent.ts` with the tools that your agent already has.

## Limits of the example

- The agent works on the document as it was when the person sent the message. It does not see what other people write while it
  works.
- A change that the person applies or suggests carries the name of that person, not of the assistant.
- Conversations are kept in memory, and lost when the backend stops.

## Read more

- [Proposing changes](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/compare/editing-toolkit-proposing-changes.html):
  the Proposed changes panel.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related samples: in [`coauthor-chat-live`](../coauthor-chat-live/README.md), the backend applies the edits at once.
  [`coauthor-chat-snapshot`](../coauthor-chat-snapshot/README.md) has no real-time collaboration.
