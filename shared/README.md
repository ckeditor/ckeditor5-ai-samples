# The shared parts of the samples

The samples in this repository import this folder as the package `ckeditor5-ai-samples-shared`, for example:

```ts
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
```

It holds what the samples would otherwise copy from each other: the setup of the backend, the logs, the REST and MCP calls to
Coauthor, the look of the page, and the assistant panel. What a sample shows stays in the sample: the Coauthor session, the agent and
its instructions, the editor, and what a reply does to the document.

The package has no build step. The samples run its TypeScript files as they are, like their own.

## Backend

| File                                                     | What it holds                                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [`backend/env.ts`](backend/env.ts)                       | `readEnv()`: reads `.env` and stops with a clear message when a value is missing                       |
| [`backend/model.ts`](backend/model.ts)                   | `createModel()`: the model of the agent, from `MODEL_PROVIDER`, `MODEL` and `MODEL_API_KEY`            |
| [`backend/log.ts`](backend/log.ts)                       | `logFlow()`: the log in the terminal, with the ID of the request on each line                          |
| [`backend/agent-log.ts`](backend/agent-log.ts)           | The callbacks that print each step and tool call of a `ToolLoopAgent`                                  |
| [`backend/coauthor-api.ts`](backend/coauthor-api.ts)     | The REST calls to Coauthor, the backend token, and the MCP connection with the tools that a sample picks |
| [`backend/snapshot.ts`](backend/snapshot.ts)             | For a session on a snapshot: the schema of the snapshot and its comments, and `toSnapshotTarget()`     |
| [`backend/editor-token.ts`](backend/editor-token.ts)     | The token of the editor in the browser, for real-time collaboration                                    |
| [`backend/conversations.ts`](backend/conversations.ts)   | The conversations of the chat in memory, the history for the model, and the log of a turn              |
| [`backend/http.ts`](backend/http.ts)                     | The Express app, the check of a request body, and the error answers                                    |
| [`backend/steps.ts`](backend/steps.ts)                   | `createStepStream()`: sends the steps of a turn to the assistant panel while the agent works           |
| [`backend/dev-server.ts`](backend/dev-server.ts)         | `serveExample()`: serves the page of the sample with Vite, on the port of the backend                  |
| [`scripts/upload-bundle.ts`](scripts/upload-bundle.ts)   | `uploadEditorBundles()`: builds one or more editor bundles and uploads them to Cloud Services          |

## Frontend

Every sample has the same look: a made-up workspace with a sidebar, the document in the middle, and the assistant next to it.

| File                                                                 | What it holds                                                                          |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [`frontend/workspace.css`](frontend/workspace.css)                   | The look of the page: the sidebar, the top bar, the document and the assistant. A sample adds its own styles after it |
| [`frontend/assistant.ts`](frontend/assistant.ts)                     | `createAssistant()`: the assistant panel. Each message shows the steps of the agent, then the reply, with a place for the Proposed changes UI. History and New chat are there when the sample keeps conversations. `listenToSteps()` reads the step stream of the backend |
| [`frontend/workspace.ts`](frontend/workspace.ts)                     | `showPerson()`: the person who is signed in, at the bottom of the sidebar and in the top bar |
| [`frontend/editing-toolkit.ts`](frontend/editing-toolkit.ts)         | Compare: the snapshot, the Proposed changes panel, and applying changes at once        |
| [`frontend/collaboration-data.ts`](frontend/collaboration-data.ts)   | The comment threads and suggestions that go to Coauthor with a snapshot                |
| [`frontend/people.ts`](frontend/people.ts)                           | For a page with several people: the person that `?user=` names, and links to the others |
| [`frontend/radio-group.ts`](frontend/radio-group.ts)                 | A choice in the top bar, such as what happens with the agent's changes                 |
| [`frontend/editor-errors.ts`](frontend/editor-errors.ts)             | Shows a problem with the editor or the license key above the editor                    |
| [`frontend/request.ts`](frontend/request.ts)                         | `requestJson()`: a call to the backend of the sample                                   |

### The page of a sample

`frontend/index.html` of a sample holds this markup. The class names are those of `workspace.css`:

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap" />

<div class="shell">
  <aside class="sidebar" aria-label="Workspace">
    <div class="team">
      <span class="team__logo" aria-hidden="true">N</span>
      <div><div class="team__name">Northwind</div><div class="team__plan">Reporting workspace</div></div>
    </div>
    <div class="section-label">Reports</div>
    <nav class="nav">
      <a class="is-active" href="#">Annual report 2025</a>
      <a href="#" aria-disabled="true">Quarterly report Q3</a>
    </nav>
    <!-- What the sample adds to the sidebar goes here. -->
    <div class="me" id="me"></div>
  </aside>
  <main class="main">
    <div class="topbar">
      <div class="crumbs">Reports <span>/</span> <b>Annual report 2025</b></div>
      <div class="topbar__right">
        <div id="presence-list"></div>
        <div id="whoami"></div>
      </div>
    </div>
    <div class="doc__body">
      <section class="doc__page editor-pane"><div id="editor"></div></section>
      <aside class="doc__sidebar" id="assistant"></aside>
    </div>
  </main>
</div>
```

`frontend/src/main.ts` of the sample then fills it:

```ts
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
import './styles.css';

showPerson(
  { me: document.querySelector('#me')!, badge: document.querySelector('#whoami')! },
  { name: 'Finn Carter', role: 'Finance lead', tone: 'finance' },
  'Finance · edits 4 of 13 sections',
);

createAssistant(document.querySelector('#assistant')!, {
  title: 'Finn\'s assistant',
  scope: 'Edits only your sections · as suggestions',
  send: userMsg => sendMessage(userMsg),
  showReply(reply, feed) {
    feed.addReply(reply.assistantMsg);
    if (reply.edited) feed.addNotice('The changes are in the document as suggestions.');
  },
  listenToSteps: onStep => listenToSteps('/steps?user=finn', onStep),
});
```

- **A colour for a person.** `tone` adds the class `tone_<tone>` to the avatar and the badge. The sample gives it its colours:
  `.tone_finance { --tone: #075985; --tone-soft: #e0f2fe; }`.
- **The steps of the agent.** The backend calls `emit()` of `createStepStream()` for each step, and serves the stream at an address
  of its own. Without `listenToSteps`, a turn shows "Working" and then its result.
- **History and New chat.** Pass `history` when the backend keeps the conversations of the person:

  ```ts
  history: {
    list: () => listConversations(userId),
    currentId: () => conversationId,
    async open(id) {
      const conversation = await getConversation(id, userId);

      conversationId = conversation.id;

      return conversation.turns.map(turn => ({ userMsg: turn.userMsg, reply: turn }));
    },
    startNew: () => { conversationId = undefined; },
  },
  ```

- **The Proposed changes UI.** `feed.addReply(text, review)` shows `review` under the text of the reply, where `review` is what
  `proposeChanges()` of `frontend/editing-toolkit.ts` returns.
- **Several people.** `<p class="sidebar__note" id="people"></p>` above `.me` holds the links of `showPersonLinks()`.
- **A choice.** `createRadioGroup()` goes into `.topbar__right`, before the presence list.
- **No assistant.** A page with a panel of its own puts it in `.doc__sidebar`. A page with no panel leaves `.doc__sidebar` out.

### The earlier look

The samples that did not move to the workspace yet use these files. They go away when the last sample has moved.

| File                                                                 | What it holds                                                                          |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [`frontend/styles.css`](frontend/styles.css)                         | The earlier layout of the page, the header and the chat                                |
| [`frontend/chat/panel.ts`](frontend/chat/panel.ts)                   | `createChatPanel()`: the chat with History and New chat. The sample sends and renders  |
| [`frontend/chat/feed.ts`](frontend/chat/feed.ts)                     | The messages, notices and errors of the chat, and a place for the Proposed changes UI  |

## A sample on its own

A sample in this repository finds the package through the npm workspace. To give a sample to someone as one folder, pack it:

```sh
npm run pack-sample -- coauthor-chat-snapshot
```

`dist/coauthor-chat-snapshot.zip` then holds the sample with a copy of this folder, linked as `file:./shared`, and a lockfile of
its own. `.env` stays out.

## Checks

```sh
npm run typecheck
npm test
```
