# The shared parts of the samples

The samples in this repository import this folder as the package `ckeditor5-ai-samples-shared`, for example:

```ts
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
```

It holds what the samples would otherwise copy from each other: the setup of the backend, the logs, the REST and MCP calls to
Coauthor, the standard editor presets, the look of the page, and the assistant panel. What a sample shows stays in the sample: the
agent and its instructions, custom tools, domain checks, and custom editor plugins.

The package has no build step. The samples run its TypeScript files as they are, like their own.

## Backend

| File                                                             | What it holds                                                                                                          |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [`backend/env.ts`](backend/env.ts)                               | `readEnv()`: reads `.env` and stops with a clear message when a value is missing                                       |
| [`backend/model.ts`](backend/model.ts)                           | `createModel()`: the model of the agent, from the values of `MODEL_PROVIDER`, `MODEL` and `MODEL_API_KEY`              |
| [`backend/log.ts`](backend/log.ts)                               | `logFlow()`: the log in the terminal. An entry of a request starts with the short ID of that request                   |
| [`backend/agent-log.ts`](backend/agent-log.ts)                   | The callbacks that print each step and tool call of a `ToolLoopAgent`                                                  |
| [`backend/coauthor-rest.ts`](backend/coauthor-rest.ts)           | The REST calls to Coauthor, backend token signing, `COAUTHOR_DOCUMENT_TOOLS`, and `applySession()`                     |
| [`backend/coauthor-api.ts`](backend/coauthor-api.ts)             | Re-exports the main parts of `coauthor-rest.ts`, and adds the AI SDK MCP connection with the tools that a sample picks |
| [`backend/cloud-services.ts`](backend/cloud-services.ts)         | `callCloudServicesApi()`: the signed calls to the REST API of Cloud Services                                           |
| [`backend/coauthor-snapshot.ts`](backend/coauthor-snapshot.ts)   | `CoauthorSnapshotSessions`: opens and manages Coauthor sessions on browser snapshots                                   |
| [`backend/coauthor-live.ts`](backend/coauthor-live.ts)           | `CoauthorLiveSessions`: opens, applies (with retry), and closes Coauthor sessions on live documents                    |
| [`backend/collaboration-data.ts`](backend/collaboration-data.ts) | The schemas of comment threads and suggestions that accompany document HTML                                            |
| [`backend/snapshot.ts`](backend/snapshot.ts)                     | For a session on a snapshot: the schema of the snapshot and its comments, and `toSnapshotTarget()`                     |
| [`backend/html-sections.ts`](backend/html-sections.ts)           | `HtmlSectionSplitter`: splits top-level HTML fragments into heading-delimited sections using `parse5`                  |
| [`backend/mcp-server.ts`](backend/mcp-server.ts)                 | `serveMcpTools()`: an MCP server over Streamable HTTP, as an Express handler                                           |
| [`backend/editor-token.ts`](backend/editor-token.ts)             | The token of the editor in the browser, for real-time collaboration                                                    |
| [`backend/conversations.ts`](backend/conversations.ts)           | `ConversationStore`: in-memory conversations, history for the model, and turn logging                                  |
| [`backend/routes.ts`](backend/routes.ts)                         | `addRtcRoutes()` and `addConversationRoutes()`: standard `/config`, `/token`, and `/conversations` routes              |
| [`backend/http.ts`](backend/http.ts)                             | The Express app, the check of a request body, and the error answers                                                    |
| [`backend/steps.ts`](backend/steps.ts)                           | `StepStream`: sends the steps of a turn to the assistant panel over Server-Sent Events                                 |
| [`backend/dev-server.ts`](backend/dev-server.ts)                 | `serveExample()`: serves the page of the sample with Vite, on the port of the backend                                  |
| [`scripts/upload-bundle.ts`](scripts/upload-bundle.ts)           | `uploadEditorBundles()`: builds one or more editor bundles and uploads them to Cloud Services                          |

## Editor

| File                                     | What it holds                                                                                         |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [`editor/presets.ts`](editor/presets.ts) | Standard CKEditor 5 plugin lists, collaboration/RTC plugin groups, toolbar, and comment editor config |

## Frontend

Every sample has the same look: a made-up workspace with a sidebar, the document in the middle, and the assistant next to it.

| File                                                                 | What it holds                                                                                                              |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [`frontend/workspace.css`](frontend/workspace.css)                   | The look of the page: the sidebar, the top bar, the document and the assistant. A sample adds its own styles after it      |
| [`frontend/assistant.ts`](frontend/assistant.ts)                     | `createAssistant()`: the assistant panel with live steps, replies, attachments, and optional history                       |
| [`frontend/conversation-client.ts`](frontend/conversation-client.ts) | `ConversationClient`: browser client for `/conversations` routes with an `asHistory()` adapter                             |
| [`frontend/workspace.ts`](frontend/workspace.ts)                     | `showPerson()`: the person who is signed in, at the bottom of the sidebar and in the top bar                               |
| [`frontend/editing-toolkit.ts`](frontend/editing-toolkit.ts)         | Compare helpers (`takeSnapshot`, `hasChanges`, `proposeChanges`, `applyChanges`, `applyAsSuggestions`, `ReviewStateSaver`) |
| [`frontend/collaboration-data.ts`](frontend/collaboration-data.ts)   | Captures comment threads and suggestions from the editor                                                                   |
| [`frontend/users.ts`](frontend/users.ts)                             | `createSingleUserPlugin()`: CKEditor 5 plugin registering a single local user for Comments and Track Changes               |
| [`frontend/people.ts`](frontend/people.ts)                           | For a page with several people: the person that `?user=` names, and links to the others                                    |
| [`frontend/radio-group.ts`](frontend/radio-group.ts)                 | A choice in the top bar, such as what happens with the agent's changes                                                     |
| [`frontend/editor-errors.ts`](frontend/editor-errors.ts)             | Shows a problem with the editor or the license key above the editor                                                        |
| [`frontend/request.ts`](frontend/request.ts)                         | `requestJson()` and `postSse()`: JSON and SSE calls to the backend of the sample                                           |

## A sample on its own

A sample in this repository finds the package through the npm workspace. To give a sample to someone as one folder, pack it in
the root of the repository:

```sh
npm run pack-sample -- coauthor-chat-snapshot
```

`dist/coauthor-chat-snapshot.zip` then holds the sample with only the files from `shared/` that it imports, linked as `file:./shared`,
with pruned `peerDependencies` and a lockfile of its own. `.env` stays out.

## Checks

```sh
npm run typecheck
npm test
```
