# The shared parts of the samples

The samples in this repository import this folder as the package `ckeditor5-ai-samples-shared`, for example:

```ts
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
```

It holds what the samples would otherwise copy from each other: the setup of the backend, the logs, the REST and MCP calls to
Coauthor, and the chat panel. What a sample shows stays in the sample: the Coauthor session, the agent and its instructions, the
editor, and what a reply does to the document.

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
| [`backend/dev-server.ts`](backend/dev-server.ts)         | `serveExample()`: serves the page of the sample with Vite, on the port of the backend                  |
| [`scripts/upload-bundle.ts`](scripts/upload-bundle.ts)   | `uploadEditorBundles()`: builds one or more editor bundles and uploads them to Cloud Services          |

## Frontend

| File                                                                 | What it holds                                                                          |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [`frontend/chat/panel.ts`](frontend/chat/panel.ts)                   | `createChatPanel()`: the chat with History and New chat. The sample sends and renders  |
| [`frontend/chat/feed.ts`](frontend/chat/feed.ts)                     | The messages, notices and errors of the chat, and a place for the Proposed changes UI  |
| [`frontend/editing-toolkit.ts`](frontend/editing-toolkit.ts)         | Compare: the snapshot, the Proposed changes panel, and applying changes at once        |
| [`frontend/collaboration-data.ts`](frontend/collaboration-data.ts)   | The comment threads and suggestions that go to Coauthor with a snapshot                |
| [`frontend/radio-group.ts`](frontend/radio-group.ts)                 | A choice in the header, such as what happens with the agent's changes                  |
| [`frontend/people.ts`](frontend/people.ts)                           | For a page with several people: the person that `?user=` names, and links to the others |
| [`frontend/editor-errors.ts`](frontend/editor-errors.ts)             | Shows a problem with the editor or the license key above the editor                    |
| [`frontend/request.ts`](frontend/request.ts)                         | `requestJson()`: a call to the backend of the sample                                   |
| [`frontend/styles.css`](frontend/styles.css)                         | The layout of the page, the header and the chat. A sample adds its own styles after it |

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
