# One long live document, many owners: section-scoped coauthoring

One long financial report is open in CKEditor&nbsp;5 with real-time collaboration. Several people work on it at the same time,
and each of them has an assistant next to the report. Each team owns a subset of the report's sections. A person can change only
the sections of their team, and so can the assistant that works for that person. The disclosure sections are read-only for
everyone.

```mermaid
flowchart LR
    subgraph Browser["Browser (per user)"]
        Editor["<b>CKEditor 5 RTC</b><br/>SectionAccess lock<br/>(convenience UI)"]
        Assistant["<b>ReportAssistant</b><br/>Chat panel + SSE steps"]
    end

    subgraph Backend["Backend (Express)"]
        Chat["<b>SectionChatService</b><br/>/me · /chat · /steps"]
        Agent["<b>SectionScopedAgent</b><br/>AI SDK tool loop"]
        Checker["<b>SectionBoundaryChecker</b><br/>Diff baseline vs working copy<br/>before apply()"]
    end

    Cloud["<b>Cloud Services &amp; CKEditor Coauthor</b><br/>Live RTC document<br/>REST + MCP session (applyOn: 'request')"]

    Editor <-- "Live RTC WebSocket" --> Cloud
    Assistant -- "POST /chat" --> Chat
    Chat -- "SSE /steps" --> Assistant
    Chat --> Agent
    Chat -- "REST open / working-copy / apply / close" --> Cloud
    Agent -- "MCP document tools" --> Cloud
    Chat --> Checker
```

The report stays one document with one root in Cloud Services, so each person's agent can read the entire report while editing
only its team's sections:

- **For the agent: a server-side check before `apply()`.** The agent edits a Coauthor live session whose changes wait in the
  working copy (`applyOn: 'request'`). When the agent finishes, `SectionBoundaryChecker` compares the working copy against the
  baseline HTML section by section. If every change is inside the user's team sections, the backend calls `apply()` and the edits
  reach every open editor as suggestions. Otherwise nothing is applied.
- **For the person: a lock in the editor.** `SectionAccess` makes other teams' and read-only sections non-editable in the browser.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers Real-time Collaboration, Comments, Track Changes and the Editing Toolkit.
- **An API key of a model provider:** Anthropic, OpenAI, Google, xAI or Amazon Bedrock.

## Run it

1. Copy `.env.example` to `.env`, and fill in your values. `.env.example` says where to find each one in the
   [Customer Portal](https://portal.ckeditor.com/).

2. Install the packages:

   ```sh
   npm install
   ```

3. Upload the editor bundle. Coauthor validates the agent's edits with this copy of the editor, and loads the report with it when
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
   editor that opens the report initializes it in Cloud Services from `document/document.html`.

6. As Finn, click **Item 7** in the sidebar and ask the assistant:

   _Shorten the pooling agreement paragraph in the Overview of Item 7._

   The assistant streams its steps live. Its edits appear in both windows as suggestions from "Finn Carter's assistant".

7. As Leo, ask the same. The assistant changes nothing and explains that Item 7 belongs to the finance team. Then ask:

   _Turn the litigation risks in Item 3 into a bulleted list._

   This time it succeeds, and Finn sees Leo's suggestion in Item 3.

8. Type in a section owned by another team: the editor blocks it. Accept or reject suggestions in your own sections.

The people and their sections:

| Person      | Team     | Sections                                       |
| ----------- | -------- | ---------------------------------------------- |
| Ada Brooks  | business | Item 1, Item 2                                 |
| Leo Grant   | legal    | Item 1A, Item 1B, Item 3                       |
| Rita Stone  | risk     | Item 1C                                        |
| Finn Carter | finance  | Item 5, Item 7, Item 8                         |
| nobody      |          | Item 4, Item 6, Item 7A, Important Disclosures |

Nobody can change the title or notice before the first section either.

The report stays in Cloud Services when you stop the example. To start again from `document/document.html`, give `DOCUMENT_ID` in
`.env` a new value.

## The sections

A section is a top-level `h2` heading and the blocks up to the next top-level `h2`. The `id` attribute of the `h2` identifies the
section (for example `<h2 id="item-1a">`). General HTML Support preserves the `id` in both the browser editor and Coauthor's
working copy.

[`document/sections.json`](document/sections.json) holds the section map: the `id`, `title`, `owner` team and `readOnly` flag of
each section. Only the backend reads it. The same rules apply on the backend and in the editor:

- `readOnly: true` overrides `owner`: the section belongs to nobody.
- An `h2` with no `id`, an unknown `id`, or an `id` already used by an earlier `h2` starts a section that belongs to nobody.
- Only a top-level `h2` starts a section. An `h2` inside a table cell or a list item does not.

## One chat turn

1. **Resolve the sections.** `SectionChatService` maps the user to their team and looks up its editable section IDs via
   `SectionBoundaryChecker`. It never trusts a section list from the browser.
2. **Open the session.** `CoauthorLiveSessions` opens a session on the live report in suggest mode with `applyOn: 'request'`. Each
   user gets their own assistant actor (`assistant-<userId>`), so multiple teams' assistants can work concurrently. The backend
   reads the working copy once as the baseline.
3. **Run the agent.** `SectionScopedAgent` runs the AI SDK tool loop with Coauthor's document tools and instructions listing which
   sections the agent may edit and who owns the rest. `ReportStepReporter` streams each tool call over SSE (`GET /steps`).
4. **Check section boundaries.** When the agent finishes, `SectionChatService` reads the working copy again. If it changed,
   `SectionBoundaryChecker.check()` compares the working copy to the baseline section by section. A live session's working copy
   contains only the agent's writes; concurrent human edits are merged by Coauthor during `apply()`.
5. **Apply or reject.** If the check passes, the backend calls `session.apply()`, and every open editor receives the edits as
   suggestions over real-time collaboration. If it fails, nothing is applied and the response lists the out-of-bounds sections.
6. **Close the session.** Closing after a rejection discards the unapplied edits.

### When a turn is rejected

The backend rejects all edits of a turn when:

- any section outside the user's team differs, or content before the first `h2` differs;
- the agent added, removed, moved, or edited a section heading.

### Why the agent gets no comment tools

Comments are written to the live document immediately, which Coauthor rejects while a session has unapplied edits waiting for the
boundary check. The agent therefore explains its changes in chat rather than in comment threads.

## The lock in the editor

[`SectionAccess`](frontend/src/section-access.ts) loads the user's editable section IDs from `GET /me`. It listens to
`Model#canEditAt` and returns `false` outside those sections, blocking commands, paste, undo, and accepting or discarding
suggestions there. It also intercepts `deleteContent` so Backspace or Delete cannot merge a block across a section boundary.
Locked sections are visually dimmed and each `h2` displays its owner label.

The person and the agent follow the same rule for section headings: every top-level `h2` is read-only, so it cannot be split,
deleted, converted to another block type, or edited. "Heading 2" is omitted from the heading dropdown (which also disables the
`## ` autoformat trigger), and any `h2` in pasted or dropped content is demoted to `h3` with its `id` stripped instead of
dropping the paste.

The track changes dropdown of the toolbar is the one of [`TrackChangesMenu`](frontend/src/track-changes-menu.ts). It has no
"Accept all suggestions" and no "Discard all suggestions": those two do nothing when one suggestion is in a section that the
person cannot change. A person accepts or discards the selected suggestions, or one suggestion in its balloon.

**This lock is a convenience in the browser, not a security boundary.** A user can disable client-side code and send edits over
real-time collaboration. The agent's boundary is enforced on the backend before `apply()`.

Restricted Editing is not used here because its exceptions have no owner metadata and cannot express per-team ownership.

## The files

| File                                                                       | What it holds                                                                                      |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`backend/src/server.ts`](backend/src/server.ts)                           | Composition root and Express routes (`/config`, `/token`, `/me`, `/steps`, `/chat`, `/tables`)     |
| [`backend/src/sections.ts`](backend/src/sections.ts)                       | `SectionBoundaryChecker`: section-by-section diff against the baseline using `HtmlSectionSplitter` |
| [`backend/src/chat.ts`](backend/src/chat.ts)                               | `SectionChatService`: session lifecycle, boundary enforcement, conversation history, steps         |
| [`backend/src/agent.ts`](backend/src/agent.ts)                             | `SectionScopedAgent`: AI SDK `ToolLoopAgent` with team-scoped instructions                         |
| [`backend/src/steps.ts`](backend/src/steps.ts)                             | `ReportStepReporter`: maps Coauthor tool calls to live assistant progress steps                    |
| [`backend/src/users.ts`](backend/src/users.ts)                             | Demo users and their teams                                                                         |
| [`backend/src/types.ts`](backend/src/types.ts)                             | Zod request schema and chat response types                                                         |
| [`frontend/src/section-access.ts`](frontend/src/section-access.ts)         | `SectionAccess` CKEditor&nbsp;5 plugin for client-side section locking and owner badges            |
| [`frontend/src/track-changes-menu.ts`](frontend/src/track-changes-menu.ts) | `TrackChangesMenu`: the track changes dropdown without "Accept all" and "Discard all"              |
| [`frontend/src/assistant.ts`](frontend/src/assistant.ts)                   | `ReportAssistant`: mounts the shared assistant panel and handles turn replies                      |
| [`frontend/src/main.ts`](frontend/src/main.ts)                             | Initializes the RTC editor, user badge, section outline, and assistant                             |
| [`frontend/src/api.ts`](frontend/src/api.ts)                               | Typed browser client for `/config`, `/me`, `/chat`, and `/steps`                                   |
| [`frontend/src/styles.css`](frontend/src/styles.css)                       | Team colors, outline styling, and locked/editable section presentation                             |
| [`editor/plugins.ts`](editor/plugins.ts)                                   | Shared plugin list (`STANDARD_CONTENT_PLUGINS`) plus report heading and GHS `id` config            |
| [`editor/bundle.ts`](editor/bundle.ts)                                     | Cloud Services editor bundle definition matching the browser editor                                |
| [`document/`](document)                                                    | Fictional annual report (`document.html`), section map (`sections.json`), and table images         |

Coauthor live sessions (`CoauthorLiveSessions`), HTML section splitting (`HtmlSectionSplitter`), conversation storage, SSE step
streaming, RTC routes, editor presets, and the shared workspace/assistant UI live in [`shared/`](../shared).

The report is a fictional annual report (~35,000 words across 13 sections, with 26 HTML tables and 26 table images).

## Update to your setup

- **Your people.** Read the authenticated user and team from your own session middleware rather than `?user=` and `userId`.
- **Your sections.** Store the section map alongside your application's permissions and assign each section heading a stable `id`.
- **Your editor.** Add your plugins in `editor/plugins.ts`, bump `BUNDLE_VERSION` in `editor/bundle-version.ts`, and run
  `npm run upload-bundle`.
- **Your systems.** Add your own domain tools alongside `session.tools` in `SectionScopedAgent` (`backend/src/agent.ts`).

## Checks

```sh
npm run typecheck
npm test
```

The tests replace the model and Coauthor sessions with fakes, so no credentials are needed. `backend/test/sections.test.ts` covers
`SectionBoundaryChecker`, and `backend/test/chat.test.ts` covers `SectionChatService`, `SectionScopedAgent`, and the HTTP/SSE
routes.

## Limits of the example

- The editor lock for human users is client-side only and not a security boundary.
- Section headings (`h2`) are read-only for both human users and the agent; pasted `h2` elements are demoted to `h3`.
- A turn that modifies any section outside the user's team is rejected as a whole, including edits to allowed sections.
- The agent cannot post comments because edits are applied only after the boundary check passes.
- Comments or suggestions spanning across a section boundary are not supported.
- Every chat turn opens a fresh Coauthor session, including read-only questions.
- Conversations live in memory and reset when the backend restarts; the live report persists in Cloud Services.
