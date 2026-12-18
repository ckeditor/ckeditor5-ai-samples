# AI chat with Coauthor: your agent edits the live document

An AI chat next to CKEditor&nbsp;5 with real-time collaboration. Several people work on one document, and each of them has their
own assistant: your agent, which edits the document with the tools of Coauthor. When an assistant finishes, the backend applies
its edits in one step, as suggestions or as direct edits. Everyone who has the document open sees them at once.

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

Open [http://localhost:3000](http://localhost:3000), and ask in the chat:

_Use our HR data to list the core hours per region, and remove the contractors bullet._

The agent's edits arrive in the editor as suggestions by Alex Kim's assistant. Accept or reject them as you would a colleague's.
To open the same document as another person, click **Sam Lee** in the sidebar: the assistants of both can work at the same time.

## How it works

1. The browser sends the message and the chosen mode, **Suggest** or **Edit**, to the backend.
2. The backend opens a Coauthor session on the live document for the assistant of that person. With `applyOn: request`, the
   session holds the agent's edits in a working copy.
3. Your agent edits the working copy with the document tools of Coauthor. Coauthor checks each edit against the editor, so the
   agent corrects a rejected edit itself.
4. When the agent is done, the backend applies its edits in one call. Coauthor merges them with what other people wrote in the
   meantime, and real-time collaboration shows them in every open editor.
5. The backend closes the session. If the agent fails, the backend applies nothing.

## Update to your setup

- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` and `DOCUMENT_ID` in `backend/src/server.ts` new values, and run `npm run upload-bundle` again.
- **Your users.** The example trusts the person that `?user=` names. In your application, the backend takes the person from
  its sign-in, and checks that the person may edit the document.
- **Your systems.** Replace `lookupPolicyFacts` in `backend/src/agent.ts` with the tools that your agent already has.

## Limits of the example

- Every chat turn opens a new session. A turn that only answers a question pays for it too.
- Coauthor writes a long change in portions, and answers `409 apply-unfinished` until it is done. The example reports the error.
  `applySession()` in [`shared/backend/coauthor-rest.ts`](../shared/backend/coauthor-rest.ts) sends the call again for you.
- Conversations are kept in memory, and lost when the backend stops.

## Read more

- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related samples: [`coauthor-chat-snapshot`](../coauthor-chat-snapshot) has no real-time collaboration. In
  [`coauthor-chat-live-propose`](../coauthor-chat-live-propose), the person reviews the changes first.
