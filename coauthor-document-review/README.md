# Custom document review with Coauthor

Review a whole document that is open in CKEditor&nbsp;5 against your own rules, in your own flow. A person clicks
**Review document** in the editor toolbar and watches findings arrive in a review panel of the application. Each finding has a
verdict, a reason, and, where the document breaks a rule, a proposed change. The person accepts or rejects each change on its own.
Nothing changes in the document until the person accepts a change. Then the change goes in as a tracked suggestion with an AI
source pill and a comment that links to the rule and its sources.

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        Editor["<b>CKEditor 5</b><br/>• ReviewButton & SectionFocus<br/>• DocumentCompare & ProposedChanges<br/>• Track Changes & Comments"]
        Panel["<b>ReviewPanel</b><br/>• Shows the findings as they arrive<br/>• Accept or reject each change"]
    end

    subgraph Backend["Backend (Express)"]
        Reviewer["<b>DocumentReviewer</b><br/>• POST /reviews (SSE)<br/>• SectionSplitter & reportFinding<br/>• ChecklistReviewAgent"]
    end

    Coauthor["<b>CKEditor Coauthor</b><br/>Session on the snapshot<br/>(read / edit / insert)"]
    Checks["<b>Check service</b><br/>Your rules behind MCP<br/>(runCheck)"]

    Panel -- "POST /reviews (snapshot) ← SSE events" --> Reviewer
    Editor <--> Panel
    Reviewer -- "REST + MCP document tools" --> Coauthor
    Reviewer -- "MCP (HTTP)" --> Checks
```

Coauthor is what makes the proposed changes safe to accept. The agent edits a copy of the document in your editor on the server,
so each change keeps the formatting and the structure that your editor allows. The backend then cuts the copy into one change for
each finding.

The flow is general. The rules, the system that decides the verdicts, the document, and the panel are parts that you replace:
see [Update to your setup](#update-to-your-setup).

The example follows the [custom document review](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-document-review.html)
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

3. Upload the editor bundle. Coauthor loads the snapshot and checks the agent's edits with this copy of the editor. You do this
   once:

   ```sh
   npm run upload-bundle
   ```

4. Start the example:

   ```sh
   npm start
   ```

   `npm start` starts the backend, which serves the page on port 3000, and the check service of the example on port 3100.

5. Open [http://localhost:3000](http://localhost:3000), and click **Review document** in the toolbar.

   The findings arrive in the review panel one at a time, one for each of the seven checks of the checklist. The agreement has no
   clause about breach notification, so one finding proposes a new section.

6. Click a finding to see its section in the document. Then accept or reject each proposed change, or click
   **Accept all remaining** or **Reject all remaining**. An accepted change goes into the document as a suggestion, with a comment
   that links to the rule.

Optional values in `.env`:

- `CHECK_SERVICE_URL`: the MCP address of your own check service. When set, `npm start` connects to it and does not start the
  check service of the example.
- `CHECK_SERVICE_PORT`: the port of the check service that `npm start` starts. The default is `3100`.
- `PORT`: the port of the page. The default is `3000`.

To run the check service of the example on its own, use `npm run check-service`, and set
`CHECK_SERVICE_URL=http://127.0.0.1:3100/mcp` in `.env`. Without that value, `npm start` starts a second check service on the same
port. `npm run check-service` does not read `.env`: it takes `CHECK_SERVICE_PORT` from the shell.

## The three ideas of the flow

- **A checklist** is a list of **checks**. A check has a title, a rule, and the heading of the document section that it covers.
- **A section** is a heading with the blocks below it. It is the unit of the review: one check covers one section, and one finding
  changes one section.
- **A finding** is the result of one check: the verdict (`aligned`, `deviation`, or `missing`), the severity, the reason, the
  sources, and the proposed change to the section, if there is one.

## How a review runs

1. The person clicks **Review document**. `ReviewPanel` takes a snapshot of the editor (`takeSnapshot`) and sends it with the
   current comments and suggestions to `POST /reviews`. The document stays editable during the review.
2. `DocumentReviewer` opens one Coauthor session on the snapshot (`target.type: 'snapshot'`) and connects to the check service.
3. `ChecklistReviewAgent` goes through the checks of the checklist one at a time (`toolCallConcurrency: 1`). For each check, it:
   - reads the section with the document tools of Coauthor,
   - calls `runCheck` on the check service,
   - edits the working copy if the section deviates or is missing,
   - calls `reportFinding` with a reason in plain language.
4. On each `reportFinding`, `DocumentReviewer` reads the working copy, isolates the change of that section, and sends a `finding`
   event to the browser over Server-Sent Events.
5. Each finding shows its change in the Proposed changes panel: `computeChanges()` splits the differences into changes, and
   the controller and view of `ProposedChanges` show them, with a preview in the editor. The person accepts or rejects each
   change in any order, or all the remaining changes at once. An accepted change goes in as a tracked suggestion
   (`aiSource: 'documentReview'`), and the panel attaches a comment with the rule and its sources.

## How a finding gets its change

The agent edits one working copy, and the person decides on each finding on its own. The backend isolates each finding. It does
not rely on the agent to keep its edits apart:

- A section is an `h3` heading together with the blocks below it. `SectionSplitter` (built on `HtmlSectionSplitter`) splits the
  snapshot, the first working copy, and the current working copy by `h3`, and matches the sections by the `data-id` of each heading.
- A difference inside a section belongs to the finding of the check that covers the section. A new section belongs to the check
  whose section was missing.
- For each finding, the backend builds a standalone HTML document: the browser's snapshot with only that section replaced (or
  inserted) from the working copy. The browser compares that HTML against the snapshot (`DocumentCompare`) and shows the changes
  of that section in the Proposed changes panel.

The matching relies on the `data-id` of the headings. So the agent gets only the seven document tools that keep the IDs:
`getEditorGuidance`, `readDocument`, `searchDocument`, `validateHtml`, `editDocument`, `rewriteBlocks`, and `insertBlocks`.

The verdict, the severity, the rule, and the sources come directly from `runCheck`, and the backend stores them when the tool runs.
The agent supplies only the reason and the edit of the working copy.

## The check service

The check service decides the verdict of each check. It is outside the backend on purpose: the agent reads and edits, and your own
system judges. `check-service/server.ts` serves an MCP server at `/mcp` with `serveMcpTools` from [`shared/`](../shared). The
server has one tool, `runCheck(checkId, sectionText)`. The check service of the example:

1. Looks up the rule and the preferred wording of the check in `checklist/checklist.json`.
2. Looks up the outside source that the check cites in `check-service/data/references.json` (in the example, real quotes and links
   from EUR-Lex).
3. Scores the text of the section with the test of the check, a number threshold or required phrases, to get the `verdict`
   (`aligned`, `deviation`, `missing`) and the `severity` (`green`, `yellow`, `red`).

The check service speaks standard MCP over Streamable HTTP, so you can replace it with your own service, for example a rules
engine or an n8n workflow behind an MCP trigger. How your service reaches the verdict is up to you.

## The files

| File                                                                       | What it holds                                                                                                         |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [`checklist/checklist.json`](checklist/checklist.json)                     | The checklist of the example: the checks, their rules, the preferred wording, and the tests with their thresholds     |
| [`checklist/types.ts`](checklist/types.ts)                                 | The types of a checklist and of `CheckResult`, which the backend and the check service share                          |
| [`check-service/checker.ts`](check-service/checker.ts)                     | `ChecklistChecker`: finds the rule and the source, and scores the section. `CheckTools`: the `runCheck` MCP tool      |
| [`check-service/server.ts`](check-service/server.ts)                       | The server of the check service, with `CheckTools` at `/mcp`                                                          |
| [`check-service/data/references.json`](check-service/data/references.json) | The outside sources that the checks cite                                                                              |
| [`backend/src/server.ts`](backend/src/server.ts)                           | Starts the example, and has the HTTP routes of the page: `/config`, `/rules` and `POST /reviews`                      |
| [`backend/src/review.ts`](backend/src/review.ts)                           | `DocumentReviewer`: the session on the snapshot, the connection to the check service, `reportFinding`, and the events |
| [`backend/src/agent.ts`](backend/src/agent.ts)                             | `ChecklistReviewAgent`: builds the instructions from the checklist, and runs the agent loop one tool at a time        |
| [`backend/src/check-service.ts`](backend/src/check-service.ts)             | `CheckServiceClient`: connects to the check service and reads a `CheckResult`                                         |
| [`backend/src/sections.ts`](backend/src/sections.ts)                       | `SectionSplitter`: splits HTML by `h3` headings and isolates the change of each section                               |
| [`frontend/src/main.ts`](frontend/src/main.ts)                             | The editor, the sidebar of the workspace, and the start of `ReviewPanel`                                              |
| [`frontend/src/review-button.ts`](frontend/src/review-button.ts)           | `ReviewButton`: the **Review document** button of the toolbar                                                         |
| [`frontend/src/section-focus.ts`](frontend/src/section-focus.ts)           | `SectionFocus`: shows the section of a finding in the document                                                        |
| [`frontend/src/review/panel.ts`](frontend/src/review/panel.ts)             | `ReviewPanel`: reads the events, shows the findings with their proposed changes, and comments on the accepted changes |
| [`frontend/src/review/api.ts`](frontend/src/review/api.ts)                 | The calls to the backend                                                                                              |
| [`frontend/src/initialdata.ts`](frontend/src/initialdata.ts)               | The document of the example                                                                                           |
| [`editor/plugins.ts`](editor/plugins.ts)                                   | The plugins that the browser editor and the editor bundle share. They are the standard plugins of `shared/`           |
| [`editor/bundle.ts`](editor/bundle.ts)                                     | The editor bundle that `npm run upload-bundle` builds and uploads                                                     |

The sessions on a snapshot, the MCP server, the split of HTML into sections, the standard editor plugins, the look of the page,
and the Compare helpers come from [`shared/`](../shared), which all the samples use. The files above hold what this sample does
with them.

## Update to your setup

The review code has no text about agreements or playbooks. The agent gets its instructions from the checklist, the panel shows the
checklist that the backend serves, and the backend isolates the change of each finding in the same way for any rule. To review
another kind of document, you change the data and the check service, and the flow stays the same.

| Part                                           | In this example                                                                                                            | It can be                                                                                                     |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **The checklist**: what the review checks      | A company playbook for supplier agreements, with seven checks ([`checklist/checklist.json`](checklist/checklist.json))     | A style guide, a regulatory checklist, the required sections of a template, brand terms, or any list of rules |
| **The check service**: who decides the verdict | A small rules engine with number thresholds and required phrases, behind an MCP server ([`check-service/`](check-service)) | Your rules engine, a search in earlier documents, a workflow, or another model, behind one MCP tool           |
| **The document**                               | A supplier agreement with one `h3` heading for each clause                                                                 | Any document with sections: a policy, a report, a product page, a clinical protocol                           |
| **The review panel**                           | Rows with a severity, a reason, the Proposed changes panel, and sources                                                    | Any interface of your application                                                                             |

- **Your rules.** Replace `checklist/checklist.json` with your own checks. Set `subject` to what the review reads, for example
  `"the release notes of a product"`, and use `guidance` for instructions that hold for every check. The agent builds its
  instructions from this file, and the panel shows its name and rules.
- **Your judgment.** Set `CHECK_SERVICE_URL` in `.env` to your own MCP server with a `runCheck` tool. The tool answers with the
  `CheckResult` of `checklist/types.ts` as JSON text, for the `checkId` values of your checklist. With the check service of the
  example, edit the tests in the checklist and the sources in `check-service/data/references.json`.
- **Your document.** Replace `frontend/src/initialdata.ts`, or load documents from your system. A section is an `h3` heading here.
  For another heading level, change it in `backend/src/sections.ts` and `frontend/src/section-focus.ts`.
- **Your panel.** `frontend/src/review/panel.ts` is plain DOM code that reads the review events. Show the findings in any way that
  fits your application, or change what accepting does.
- **Your rule pages.** Replace the `/rules` route in `backend/src/server.ts`, and the links to it in `frontend/src/main.ts` and
  `frontend/src/review/panel.ts`, with links to the place where your rules are, such as a wiki.
- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`, and its toolbar in `frontend/src/main.ts`. Then give
  `BUNDLE_VERSION` in `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again.

The page around the editor is a made-up contracts workspace (`frontend/index.html`, and the person in `frontend/src/main.ts`).
Together with the document and the checklist, it is the only part that names agreements.

## Checks

```sh
npm run typecheck
npm test
```

The tests run the real agent loop, the real check service over HTTP, and the real Express routes. They replace only the model and
the Coauthor session with fakes, so they need no keys. One test builds the agent instructions from a second checklist, a style
guide for release notes, to show that the code does not depend on the checklist of the example.

## Limits of the example

- The state of a review is kept in the browser page. A reload of the page loses the findings that are not decided.
- The document stays editable while a review is active. The Proposed changes panel keeps each change in step with the edits, and
  shows a change as outdated when someone removes its content.
- One check covers one section, and a section is a top-level `h3` heading with the blocks below it. A check finds its section by
  words from the heading (`headings` in `checklist/checklist.json`).
- The backend ignores the edits that the agent makes outside the sections of the reported checks, and logs them as warnings.
- The comment of an accepted change attaches to the first suggestion that the change creates.

## Read more

- [Custom document review](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-document-review.html):
  the guide that this example follows.
- [Proposing changes](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/compare/editing-toolkit-proposing-changes.html):
  the Proposed changes panel.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related sample: [`coauthor-chat-snapshot`](../coauthor-chat-snapshot) has a chat on a snapshot, with the same Proposed changes
  panel.
