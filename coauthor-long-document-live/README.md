# Section ownership with Coauthor: one long live document, many owners

One long financial report is open in CKEditor&nbsp;5 with real-time collaboration. Several people work on it at the same time,
and each of them has an assistant next to the report. Each team owns some of the sections of the report. A person can change only
the sections of their team, and so can the assistant that works for that person. Some sections are read-only for everyone.

```mermaid
flowchart LR
    subgraph Browser["Browser (per person)"]
        Editor["<b>CKEditor 5</b><br/>Real-time collaboration<br/>SectionAccess lock (in the browser only)"]
        Assistant["<b>ReportAssistant</b><br/>Chat panel + live steps"]
    end

    subgraph Backend["Backend (Express)"]
        Chat["<b>SectionChatService</b><br/>One turn per message<br/>open · check · apply · close"]
        Agent["<b>SectionScopedAgent</b><br/>Agent loop"]
        Checker["<b>SectionBoundaryChecker</b><br/>Compares the working copy<br/>with the baseline before apply()"]
    end

    Cloud["<b>Cloud Services and CKEditor Coauthor</b><br/>The live report<br/>Session with applyOn: 'request'"]

    Editor <-- "Real-time collaboration" --> Cloud
    Assistant -- "POST /chat" --> Chat
    Chat -- "GET /steps (SSE)" --> Assistant
    Chat --> Agent
    Chat -- "REST (open / working-copy / apply / close)" --> Cloud
    Agent -- "MCP document tools" --> Cloud
    Chat --> Checker
```

The report stays one document in Cloud Services, so the agent of each person can read the whole report, and edit only the
sections of that person's team:

- **For the agent: a check on the backend before `apply()`.** The agent edits in a Coauthor session on the live report. The
  session holds the edits in a working copy (`applyOn: 'request'`). When the agent finishes, `SectionBoundaryChecker` compares the
  working copy with the baseline HTML, section by section. If every change is inside the sections of the person's team, the
  backend calls `apply()`, and the edits reach every open editor as suggestions. If not, the backend applies nothing.
- **For the person: a lock in the editor.** `SectionAccess` makes the sections of other teams and the read-only sections
  non-editable in the browser.

The example follows the [section ownership](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-section-ownership.html)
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

3. Upload the editor bundle. Coauthor checks the agent's edits with this copy of the editor, and loads the report with it when
   nobody has it open. You do this once:

   ```sh
   npm run upload-bundle
   ```

4. Start the example:

   ```sh
   npm start
   ```

5. Open two windows side by side: [http://localhost:3000/?user=finn](http://localhost:3000/?user=finn) for Finn Carter of the
   finance team, and [http://localhost:3000/?user=leo](http://localhost:3000/?user=leo) for Leo Grant of the legal team. The first
   editor that opens the report creates it in Cloud Services from `document/document.html`.

6. As Finn, click the link of Item 7 in the list of sections in the sidebar, and ask the assistant:

   _Shorten the pooling agreement paragraph in the Overview of Item 7._

   The assistant shows its steps while it works. Its edits appear in both windows as suggestions from "Finn Carter's assistant".

7. As Leo, ask the same. The assistant changes nothing and explains that Item 7 belongs to the finance team. Then ask:

   _Turn the litigation risks in Item 3 into a bulleted list._

   This time the assistant edits the report, and Finn sees Leo's suggestion in Item 3.

8. Type in a section of another team: the editor blocks it. Accept or reject suggestions in your own sections.

The people and their sections:

| Person      | Team     | Address      | Sections                                       |
| ----------- | -------- | ------------ | ---------------------------------------------- |
| Ada Brooks  | business | `?user=ada`  | Item 1, Item 2                                 |
| Leo Grant   | legal    | `?user=leo`  | Item 1A, Item 1B, Item 3                       |
| Rita Stone  | risk     | `?user=rita` | Item 1C                                        |
| Finn Carter | finance  | `?user=finn` | Item 5, Item 7, Item 8                         |
| nobody      |          |              | Item 4, Item 6, Item 7A, Important Disclosures |

Nobody can change the title or the notice before the first section either. Without `?user=`, the page opens as Finn Carter.

The report stays in Cloud Services when you stop the example. To start again from `document/document.html`, give `DOCUMENT_ID` in
`.env` a new value.

The page is on port 3000. To use another port, add `PORT` to `.env`.

## The sections

A section is a top-level `h2` heading and the blocks up to the next top-level `h2`. The `id` attribute of the `h2` identifies the
section (for example `<h2 id="item-1a">`). General HTML Support keeps the `id` in the browser editor and in the working copy of
Coauthor.

[`document/sections.json`](document/sections.json) holds the section map: the `id`, `title`, `owner` team and `readOnly` flag of
each section. Only the backend reads it. The page gets the sections of the person from `GET /me`. The same rules apply on the
backend and in the editor:

- `readOnly: true` overrides `owner`: the section belongs to nobody.
- An `h2` with no `id`, an unknown `id`, or an `id` that an earlier `h2` already has starts a section that belongs to nobody.
- Only a top-level `h2` starts a section. An `h2` inside a table cell or a list item does not.

## One chat turn

1. **Find the sections.** `SectionChatService` finds the team of the person, and asks `SectionBoundaryChecker` for the IDs of the
   sections that the team can change. It never trusts a list of sections from the browser.
2. **Open the session.** `CoauthorLiveSessions` opens a session on the live report in suggest mode, with `applyOn: 'request'`. Each
   person has their own assistant actor (`assistant-<userId>`), so the assistants of several teams can work at the same time. The
   backend reads the working copy once, as the baseline.
3. **Run the agent.** `SectionScopedAgent` runs the agent loop with the document tools of Coauthor. Its instructions list the
   sections that the agent may edit, and the owners of the other sections. `ReportStepReporter` sends the steps of the agent to
   the page over Server-Sent Events (`GET /steps`).
4. **Check the section boundaries.** When the agent finishes, `SectionChatService` reads the working copy again. If it changed,
   `SectionBoundaryChecker.check()` compares it with the baseline, section by section. The working copy of a live session holds
   only the writes of the agent. Coauthor merges the edits that people made in the meantime during `apply()`.
5. **Apply or reject.** If the check passes, the backend calls `session.apply()`, and every open editor gets the edits as
   suggestions over real-time collaboration. If it fails, the backend applies nothing, and the answer lists the sections that the
   agent must not change.
6. **Close the session.** A close after a rejection discards the edits that were not applied.

### When a turn is rejected

The backend rejects all edits of a turn when:

- a section outside the person's team differs, or the content before the first `h2` differs,
- the agent added, removed, moved or edited a section heading.

### Why the agent gets no tools that write comments

Coauthor writes a comment into the live document at once, and it refuses comments while a session holds edits that are not
applied. Here the edits wait for the boundary check. So the agent can read comments and suggestions, and it explains its changes
in the chat, not in comment threads.

## The lock in the editor

[`frontend/src/main.ts`](frontend/src/main.ts) gets the sections of the person from `GET /me`, and gives them to
[`SectionAccess`](frontend/src/section-access.ts) in the editor configuration. `SectionAccess` listens to `Model#canEditAt` and
returns `false` outside those sections. This blocks commands, paste, undo, and the accepting or discarding of suggestions there.
It also intercepts `deleteContent`, so Backspace or Delete cannot merge a block across a section boundary. The locked sections are
dimmed, and each `h2` shows the label of its owner.

The person and the agent follow the same rule for section headings: every top-level `h2` is read-only. It cannot be split,
deleted, edited, or turned into another kind of block. The heading dropdown has no "Heading 2", which also turns off the `## `
autoformat. An `h2` in pasted or dropped content becomes an `h3` without its `id`, so the editor does not refuse the paste.

The track changes dropdown of the toolbar is the one of [`TrackChangesMenu`](frontend/src/track-changes-menu.ts). It has no
"Accept all suggestions" and no "Discard all suggestions": those two do nothing when one suggestion is in a section that the
person cannot change. A person accepts or discards the selected suggestions, or one suggestion in its balloon.

**This lock is a convenience in the browser, not a security boundary.** The token of the editor lets a person write to the whole
document, so a person who turns off the code of the page can send edits over real-time collaboration. The boundary of the agent is
on the backend, before `apply()`.

The example does not use Restricted Editing: its exceptions have no owner, so they cannot say which team owns a section.

## The files

| File                                                                       | What it holds                                                                                               |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [`backend/src/server.ts`](backend/src/server.ts)                           | Starts the example, and has the HTTP routes of the page: `/me`, `/steps`, `/chat` and the table images      |
| [`backend/src/sections.ts`](backend/src/sections.ts)                       | `SectionBoundaryChecker`: compares the working copy with the baseline, section by section                   |
| [`backend/src/chat.ts`](backend/src/chat.ts)                               | `SectionChatService`: one turn per message, with the session, the boundary check, the history and the steps |
| [`backend/src/agent.ts`](backend/src/agent.ts)                             | `SectionScopedAgent`: the agent loop, with instructions for the sections of the team                        |
| [`backend/src/steps.ts`](backend/src/steps.ts)                             | `ReportStepReporter`: turns the tool calls of the agent into the steps that the assistant panel shows       |
| [`backend/src/users.ts`](backend/src/users.ts)                             | The example people and their teams                                                                          |
| [`backend/src/types.ts`](backend/src/types.ts)                             | The schema of the request, and the types of the answer                                                      |
| [`frontend/src/section-access.ts`](frontend/src/section-access.ts)         | `SectionAccess`: the CKEditor&nbsp;5 plugin that locks the sections in the browser and shows their owners   |
| [`frontend/src/track-changes-menu.ts`](frontend/src/track-changes-menu.ts) | `TrackChangesMenu`: the track changes dropdown without "Accept all" and "Discard all"                       |
| [`frontend/src/assistant.ts`](frontend/src/assistant.ts)                   | `ReportAssistant`: the assistant panel of the report, and what it shows after a turn                        |
| [`frontend/src/main.ts`](frontend/src/main.ts)                             | The editor, connected to the report in Cloud Services, the person, the list of sections and the assistant   |
| [`frontend/src/api.ts`](frontend/src/api.ts)                               | The calls to the backend: `/config`, `/me`, `/chat` and `/steps`                                            |
| [`frontend/src/styles.css`](frontend/src/styles.css)                       | The colors of the teams, the list of sections, and the look of locked and editable sections                 |
| [`editor/plugins.ts`](editor/plugins.ts)                                   | The plugins that the browser editor and the editor bundle share, with the headings and the `id` of an `h2`  |
| [`editor/bundle.ts`](editor/bundle.ts)                                     | The editor bundle that `npm run upload-bundle` builds and uploads                                           |
| [`document/`](document)                                                    | The report (`document.html`), the section map (`sections.json`), and the images of the tables               |

The sessions on a live document (`CoauthorLiveSessions`), the split of HTML into sections (`HtmlSectionSplitter`), the
conversations, the steps over Server-Sent Events, the `/config` and `/token` routes, the standard editor plugins, the look of the
page and the assistant panel come from [`shared/`](../shared), which all the samples use. The files above hold what this sample
does with them.

The report is a made-up annual report: about 35,000 words in 13 sections, with 26 HTML tables and 26 table images.

## Update to your setup

- **Your people.** Take the person and their team from the sign-in of your application, not from `?user=` and `userId`.
- **Your sections.** Keep the section map with the permissions of your application, and give each section heading an `id` that
  does not change.
- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`, and its toolbar in `frontend/src/main.ts`. Then give
  `BUNDLE_VERSION` in `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again. A document that is open in
  Cloud Services accepts only editors with the bundle version that it started with, so also give `DOCUMENT_ID` in `.env` a new
  value.
- **Your systems.** Add the tools that your agent already has next to `session.tools` in `SectionScopedAgent`
  (`backend/src/agent.ts`).

## Checks

```sh
npm run typecheck
npm test
```

The tests replace the model and the Coauthor sessions with fakes, so they need no keys. `backend/test/sections.test.ts` covers
`SectionBoundaryChecker`. `backend/test/chat.test.ts` covers `SectionChatService`, `SectionScopedAgent`, and the routes of the page.

## Limits of the example

- The lock in the editor works in the browser only. It is not a security boundary.
- The section headings (`h2`) are read-only for the people and for the agent. A pasted `h2` becomes an `h3`.
- A turn that changes a section outside the person's team is rejected as a whole, with its edits to the sections of the team.
- The agent cannot write comments, because the backend applies its edits only after the boundary check.
- A comment or a suggestion that crosses a section boundary is not supported.
- Every chat turn opens a new Coauthor session. A turn that only answers a question pays for it too.
- The page and the backend trust the person that `?user=` names. Anyone who opens the page can act as any of the example people.
- Conversations are kept in memory, and lost when the backend stops. The report stays in Cloud Services.

## Read more

- [Section ownership](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-section-ownership.html):
  the guide that this example follows.
- [Long documents](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-long-document.html):
  how an agent reads and edits a long document.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.
- Related sample: [`coauthor-chat-live`](../coauthor-chat-live) has the same chat on a live document, without sections.
