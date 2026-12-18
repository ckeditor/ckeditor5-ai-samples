# Section ownership with Coauthor: one long live document, many owners

One long financial report is open in CKEditor&nbsp;5 with real-time collaboration, and each person has an assistant. Each team
owns some of the sections of the report. A person can change only the sections of their team, and so can the assistant that
works for that person. The assistant can read the whole report.

The example follows the [section ownership](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-section-ownership.html)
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

Open two windows: [http://localhost:3000/?user=finn](http://localhost:3000/?user=finn) for Finn Carter of the finance team, and
[http://localhost:3000/?user=leo](http://localhost:3000/?user=leo) for Leo Grant of the legal team. As Finn, ask the assistant:

_Shorten the pooling agreement paragraph in the Overview of Item 7._

The edits appear in both windows as suggestions from "Finn Carter's assistant". As Leo, ask the same: the assistant changes
nothing, and explains that Item 7 belongs to the finance team. Then type in a section of another team: the editor blocks it.

## How it works

1. A section is a top-level `h2` heading and the blocks up to the next one. [`document/sections.json`](document/sections.json)
   says which team owns each section. Only the backend reads it.
2. The backend opens a Coauthor session on the live report in suggest mode, with `applyOn: 'request'`, so the agent's edits
   wait in a working copy. It reads the working copy once, as the baseline.
3. The agent runs with the document tools of Coauthor.
4. `SectionBoundaryChecker` compares the working copy with the baseline, section by section. If every change is inside the
   sections of the person's team, the backend applies the edits, and they reach every open editor as suggestions. If not, the
   backend applies nothing.

In the editor, `SectionAccess` locks the sections of other teams. This lock works in the browser only, and it is not a security
boundary: the boundary is the check on the backend.

## Update to your setup

- **Your people.** Take the person and their team from the sign-in of your application, not from `?user=`.
- **Your sections.** Keep the section map with the permissions of your application, and give each section heading an `id` that
  does not change.
- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` and `DOCUMENT_ID` in `.env` new values, and run `npm run upload-bundle` again.

## Limits of the example

- A turn that changes a section outside the team of the person is rejected as a whole, with its edits to the sections of the
  team.
- The section headings (`h2`) are read-only for the people and for the agent.
- The agent cannot write comments, because the backend applies its edits only after the boundary check.

## Read more

- [Long documents](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-long-document.html):
  how an agent reads and edits a long document.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related sample: [`coauthor-chat-live`](../coauthor-chat-live/README.md) has the same chat on a live document, without sections.
