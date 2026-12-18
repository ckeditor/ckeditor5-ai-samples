# Custom document review with Coauthor

A review of a whole document that is open in CKEditor&nbsp;5 against your own rules. A person clicks **Review document**, and
findings arrive in a review panel of the application. Each finding has a verdict, a reason, and, where the document breaks a
rule, a proposed change. Nothing changes in the document until the person accepts a change. Then it goes in as a suggestion,
with a comment that links to the rule.

The example follows the [custom document review](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-document-review.html)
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

`npm start` starts the backend on port 3000, and the check service of the example on port 3100. Open
[http://localhost:3000](http://localhost:3000), and click **Review document** in the toolbar.

The findings arrive one at a time, one for each of the seven checks of the checklist. Accept or reject each proposed change. An
accepted change goes into the document as a suggestion.

## How it works

1. The browser takes a snapshot of the editor, and sends it to `POST /reviews`. The document stays editable during the review.
2. The backend opens one Coauthor session on the snapshot.
3. For each check of the checklist, the agent reads the section with the document tools of Coauthor, and calls `runCheck` on
   the check service. If the section breaks the rule, the agent edits the working copy. Then it calls `reportFinding`.
4. On each `reportFinding`, the backend sends the finding and the change of that section to the browser.
5. The browser shows the change in the Proposed changes panel, with a preview in the editor.

The check service is an MCP server with one tool, `runCheck`. It is outside the backend on purpose: the agent reads and edits,
and your own system decides the verdict.

## Update to your setup

- **Your rules.** Replace `checklist/checklist.json` with your own checks. The agent builds its instructions from this file.
- **Your judgment.** Set `CHECK_SERVICE_URL` in `.env` to your own MCP server with a `runCheck` tool.
- **Your document.** Replace `frontend/src/initialdata.ts`, or load documents from your system. A section is an `h3` heading here.
- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again.

## Limits of the example

- One check covers one section, and a section is a top-level `h3` heading with the blocks below it.
- The backend ignores the edits that the agent makes outside the sections of the reported checks.
- The state of a review is kept in the browser page. A reload of the page loses the findings that are not decided.

## Read more

- [Proposing changes](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/compare/editing-toolkit-proposing-changes.html):
  the Proposed changes panel.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related sample: [`coauthor-chat-snapshot`](../coauthor-chat-snapshot/README.md) has a chat on a snapshot, with the same panel.
