# AGENTS.md

This repository holds samples of AI features built next to CKEditor&nbsp;5 with Coauthor. Each sample is a small application of
its own: a backend with an AI agent, a page with the editor and an assistant panel, and an editor bundle for Cloud Services.

This file helps an agent in two jobs:

- helping a person who pulled the repository to understand a sample, run it, and take it into their own application: the sections
  up to [Use a sample in your application](#use-a-sample-in-your-application);
- changing a sample or adding one: the sections from [Commands](#commands) on.

When you answer a question about a sample, take the answer from its README and its code. When they do not say, look it up in the
[documentation of CKEditor&nbsp;5](https://ckeditor.com/docs/ckeditor5/latest/) or of
[Cloud Services](https://ckeditor.com/docs/cs/latest/), and do not guess an API.

## The samples

The table in [`README.md`](README.md) says what each sample shows. They differ in two choices that matter to a person who picks one:

- **What the agent edits.** On a _snapshot_, the browser sends a copy of the document with each message, and Coauthor works on that
  copy (`coauthor-chat-snapshot`, `coauthor-chat-live-propose`, `coauthor-document-review`). On a _live_ document, Coauthor opens
  the document in Cloud Services, next to the people who edit it in real time (`coauthor-chat-live`, `coauthor-long-document-live`,
  `coauthor-multi-editor`).
- **How the edits reach the document.** They go into the document at once, as edits or as suggestions, or the person first reviews
  each change in the browser and applies, suggests or rejects it. The README of each sample says which, in "One chat turn" or a
  section like it.

What every sample has in common is in [`shared/`](shared), and [`shared/README.md`](shared/README.md) lists it file by file.

## Read a sample

Read the files of a sample in this order. Each one leads to the next:

1. `README.md`: what the sample shows, a diagram of its parts, and the steps of one turn.
2. `backend/src/server.ts`: the routes, and below them how the backend starts: which values of `.env` it reads, which model and
   which Coauthor sessions it creates.
3. `backend/src/chat.ts` (in `coauthor-document-review`, `backend/src/review.ts`): one turn, from the message of the person to the
   reply. It opens the Coauthor session, runs the agent, and applies the edits or returns them to the browser.
4. `backend/src/agent.ts`: the agent, its instructions, and the tools of the sample next to the document tools of Coauthor.
5. `frontend/src/main.ts`: the editor, its plugins and configuration, and the assistant panel.
6. `frontend/src/chat.ts` or the file that `main.ts` imports for the assistant: what the page sends with a message, and what it does
   with the reply.
7. `editor/plugins.ts`: the plugins of the editor, which the page and the editor bundle share.

A call into `ckeditor5-ai-samples-shared/…` leads to `shared/`. The tests in `backend/test/` show what a turn does, with a fake
model and a fake Coauthor session.

These words come back in the code and the READMEs:

| Word             | What it means                                                                                                                                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coauthor session | The work of one agent on one document. The backend opens it, the agent edits its working copy, the backend closes it                                                                                                                                                                                    |
| Working copy     | The document as the agent has edited it so far, inside the session                                                                                                                                                                                                                                      |
| Apply            | The call with which the backend writes the working copy into the live document                                                                                                                                                                                                                          |
| Editor bundle    | The copy of the editor that Cloud Services runs to check and apply the edits of the agent. `npm run upload-bundle` uploads it                                                                                                                                                                           |
| `BUNDLE_VERSION` | The version of the editor bundle, in `editor/bundle-version.ts`. `coauthor-multi-editor` has one per editor, in `editor/editors.ts`                                                                                                                                                                     |
| `DOCUMENT_ID`    | The ID of the document in Cloud Services, in `backend/src/server.ts`; in `coauthor-long-document-live` in `.env`, and in `coauthor-multi-editor` one per editor in `editor/editors.ts`. Only the samples with real-time collaboration have one. A new ID starts a new document from the example content |

## Run a sample

A person needs:

- Node.js 22.18 or later;
- a Cloud Services environment with Coauthor turned on: [contact CKEditor](https://ckeditor.com/contact/) to turn it on;
- a license key that covers the features that the README of the sample lists under "What you need";
- an API key of a selected model provider.

Then, in the root of the repository and in the folder of the sample:

```sh
npm install
cd coauthor-chat-snapshot
cp .env.example .env
npm run upload-bundle
npm start
```

1. `npm install` in the root installs the packages of every sample, because the repository is an npm workspace.
2. The person fills in `.env`. `.env.example` says where to find each value in the
   [Customer Portal](https://portal.ckeditor.com/). Never ask for these values in the chat, and never write them into a file other
   than `.env`. `.env` stays out of git.
3. `npm run upload-bundle` uploads the editor bundle, once, before the page opens for the first time. It uses `API_SECRET`.
4. `npm start` starts the backend, which also serves the page, on [http://localhost:3000](http://localhost:3000). `PORT` in `.env`
   sets another port, so that several samples can run at once.
5. The README of the sample, under "Run it", says what to ask in the chat and what happens. Some samples open as several people:
   `?user=` in the address names the person.

The tests need no keys: `npm test` in the folder of a sample runs them with a fake model and a fake Coauthor session.

## When a sample does not run

| What happens                                        | What to do                                                                                                           |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `Fill in … in .env` when the backend starts         | Fill in the values that the message names. `.env.example` says where to find them                                    |
| The editor shows a problem with the license key     | The license key does not cover a feature of the sample. "What you need" in its README lists them                     |
| An error about the editor bundle or its version     | Run `npm run upload-bundle`. After a change of the plugins, give `BUNDLE_VERSION` and `DOCUMENT_ID` new values first |
| The document is not the example content any more    | The document stays in Cloud Services. Give `DOCUMENT_ID` a new value to start again                                  |
| `EADDRINUSE` error                                  | Another sample runs. Stop it, or set a different `PORT` in `.env`                                                    |
| The agent fails with an error of the model provider | Check `MODEL_PROVIDER`, `MODEL` and `MODEL_API_KEY` in `.env`. Amazon Bedrock also needs `AWS_REGION`                |

The backend prints each step of a turn, each tool call of the agent, and each error in the terminal where `npm start` runs. Read
it before you guess.

## Use a sample in your application

- `npm run pack-sample -- <sample>` in the root writes `dist/<sample>.zip`: the sample with only the files of `shared/` that it
  uses, which runs outside this repository.
- The section "Update to your setup" of each README (in `coauthor-document-review`, "Make it your review") says what to change. In
  short:
  - **the editor:** the plugins in `editor/plugins.ts`, then a new `BUNDLE_VERSION` and `npm run upload-bundle`;
  - **the documents:** the sample works on a fixed `DOCUMENT_ID`; an application names the document that the person has open, and
    the backend checks that the person may edit it;
  - **the users:** the sample trusts the person that `?user=` names; an application takes the person from its sign-in, and
    `signEditorToken()` in `shared/backend/editor-token.ts` signs their token;
  - **the tools of the agent:** replace the made-up tools of the sample in `backend/src/agent.ts` with your own systems;
  - **the model:** `MODEL_PROVIDER` and `MODEL` in `.env`, read by `createModel()` in `shared/backend/model.ts`.
- `ACCESS_KEY`, `API_SECRET` and `MODEL_API_KEY` stay in the backend. The page gets only what the `/config` route sends.
- "Limits of the example" in each README lists what the sample leaves out, such as keeping conversations only in memory.

## Commands

From here on, this file is about changing the samples. Each sample shows one idea, and a person reads it to learn how to
build that idea, so a sample:

- looks like the other samples: it uses the UI of the shared package and adds no look of its own;
- uses CKEditor&nbsp;5 the way its documentation describes;
- is as short and as simple as it can be: no clever syntax, and nothing that the idea does not need.

`npm run lint` checks most of the rules below. Each message of the linter names the section of this file that explains the rule.

Run these commands in the root of the repository, with Node.js 22.18 or later:

| Command                           | What it does                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm install`                     | Installs the packages of every sample and of `shared/`: the repository is an npm workspace |
| `npm run format`                  | Formats every file with Prettier                                                           |
| `npm run lint`                    | Runs linter with the rules of the samples, then `scripts/check-samples.ts`                 |
| `npm run typecheck`               | Checks the types in every sample and in `shared/`                                          |
| `npm test`                        | Runs the tests of every sample and of `shared/`                                            |
| `npm run pack-sample -- <sample>` | Packs a sample with its own copy of `shared/` into `dist/<sample>.zip`                     |

In the folder of a sample, `npm start` starts it and `npm run upload-bundle` uploads its editor bundle. Both need a `.env`, so you
do not run them to check your work.

Before you finish, `npm run format`, `npm run lint`, `npm run typecheck` and `npm test` all pass.

## The repository

```
shared/                     the package ckeditor5-ai-samples-shared: what the samples would otherwise copy from each other
coauthor-<idea>/            one sample
scripts/pack-sample.ts      packs a sample to give it to someone
scripts/check-samples.ts    the checks that linter cannot do: files, scripts, versions, HTML and READMEs
scripts/lint/               the linter rules of this repository
```

## The shared package

- Import the shared parts from the package, for example `ckeditor5-ai-samples-shared/backend/model`. Never import them with a relative
  path such as `../../shared/backend/model.js`.
- A sample imports nothing from another sample.
- Read [`shared/README.md`](shared/README.md) before you write code. It lists what each file of `shared/` holds. Use what is there
  before you write your own.
- What the idea is about stays in the sample: the agent and its instructions, its own tools, domain checks, its own editor plugins,
  and the example content.
- When a sample needs something that is not about its idea, and `shared/` does not have it, such as a new part of the page, add it to
  `shared/`. Keep it general, add a test in `shared/test/` when it has logic, and add a row to `shared/README.md`.

## The shape of a sample

[`coauthor-chat-live-propose`](coauthor-chat-live-propose) is the smallest sample. Start from it, and keep the names of its files:

```
coauthor-<idea>/
  README.md                  what the sample shows and how to run it (see The README of a sample)
  .env.example               every value of .env, with where to find it in the Customer Portal
  .gitignore                 node_modules/, dist/, .env
  package.json               the same scripts and versions as the other samples
  tsconfig.json              the same as in the other samples
  backend/src/               the server, the agent and its tools, one turn of the chat, and the schemas of the requests
  backend/test/              the tests
  frontend/                  the page and its code: the workspace of shared/frontend/workspace.css, the editor and the assistant
  editor/                    the plugins of the editor, and the editor bundle for Cloud Services with its version
  scripts/                   uploads the editor bundle
```

A sample adds a file only when its idea needs one. In the backend:

- `createServerApp()` takes what it needs as arguments, so that the tests can pass fakes. It adds the standard routes with
  `addRtcRoutes()` and `addConversationRoutes()`, checks each body with `parseBody()` and a zod schema, and ends with
  `app.use(handleErrors)`.
- The start of the server reads `.env` with `readEnv()`, creates the model with `createModel()`, and serves the page with
  `serveExample()`.
- The agent is a `ToolLoopAgent` from `ai`, with `stopWhen: stepCountIs(…)` and `...agentLogHooks()`. Its tools use `tool()` and a
  zod `inputSchema`.
- The backend logs with `logFlow()` from `shared/backend/log`, not with `console.log()`.

## The look

Every sample has the same look: a made-up workspace with a sidebar, the document in the middle, and the assistant next to it.

- `frontend/index.html` has the markup of [`coauthor-chat-live-propose/frontend/index.html`](coauthor-chat-live-propose/frontend/index.html).
  Change only the names and texts of the made-up workspace.
- `frontend/src/main.ts` imports these styles, and no others:

  ```ts
  import 'ckeditor5/ckeditor5.css';
  import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
  import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
  ```

- A sample has no `.css` file, no `<style>`, no `style` attribute, and does not set `element.style`.
- Use the parts of `shared/frontend` before you build your own: `createAssistant()` for the assistant, `showPerson()` and
  `showPersonLinks()` for the people, `createRadioGroup()` for a choice in the top bar, `showEditorErrors()` for a problem with the
  editor, and the others that `shared/README.md` lists.
- A sample may add elements to the page, with the classes of `shared/frontend/workspace.css`. When they need a look that
  `workspace.css` does not have, add the look there.

## CKEditor 5

Use CKEditor&nbsp;5 the way [its documentation](https://ckeditor.com/docs/ckeditor5/latest/) describes. When you are not sure how
to do something, look it up there, and do not work around the editor.

- Import from `ckeditor5` and `ckeditor5-premium-features`, never from `@ckeditor/ckeditor5-*` or from a `src/` folder.
- Create the editor with `ClassicEditor.create({ attachTo, licenseKey, plugins, … })`, and pass its errors to the handler of
  `showEditorErrors()`: `.catch(onEditorError)`.
- The plugins are in `editor/plugins.ts`, built from the presets of `shared/editor/presets.ts`, such as
  `STANDARD_CONTENT_PLUGINS` and `RTC_PLUGINS`. The page and the editor bundle use the same list, because Coauthor checks the
  edits of the agent with the editor bundle. The toolbar, images and tables use `STANDARD_TOOLBAR`, `STANDARD_IMAGE_CONFIG` and
  `STANDARD_TABLE_CONFIG`.
- The license key, the web socket URL, the bundle version and the ID of the document come from the `/config` route of the backend.
  The page never holds a key.
- When you change the plugins, give `BUNDLE_VERSION` a new value, and also the ID of the document: a document in Cloud Services
  accepts only the bundle version that it started with.
- An editor plugin of a sample is a class that extends `Plugin`, with `static get pluginName()`, as the
  [framework documentation](https://ckeditor.com/docs/ckeditor5/latest/framework/index.html) shows.
- Cloud Services and its editor bundles: [their documentation](https://ckeditor.com/docs/cs/latest/).

## Simple code

A person reads a sample to learn one idea. Each line that is not about that idea is in the way.

- Write only what the idea needs: no options, settings, layers or helpers for later, and no handling of a case that the example
  never meets. An interface is fine when the tests pass a fake through it.
- Let errors reach `handleErrors` in the backend. Catch an error only when the sample shows what happens next.
- Use plain syntax. The linter rejects:
  - nested ternaries, logical assignment (`??=`, `||=`, `&&=`), the comma operator, `void`, bitwise operators, and implicit type
    conversion such as `!!value` or `+value`;
  - generators, tagged templates, labels, and parameter properties (`constructor(private readonly model: Model)`);
  - `any`, and a type import that is not written as `import type`;
  - `default` exports, and imports that go in a circle.
- Use only `console.error()` and `console.warn()` outside the logs of `shared/`.
- Follow the code around you: when the samples already do something one way, do it that way.

## Packages

- A sample depends on the same packages as the other samples, and on `ckeditor5-ai-samples-shared` as `"*"`.
- A package that `shared/package.json` also lists has the same version as there. `scripts/check-samples.ts` checks it.
- Add a package only when the idea needs it, and not when a few lines of code do the same.

## Tests

The tests of a sample are in `backend/test/*.test.ts`. They use `node:test` and `node:assert/strict`, and need no keys and no
network:

- the model is a `MockLanguageModelV4` from `ai/test`, with the replies and tool calls of the test;
- the Coauthor session is a fake class in the test, which implements the interface that the backend takes;
- the backend runs with `createServerApp()` on port 0, and the test calls it with `fetch()`.

Test what the idea adds: its routes, what its agent gets (tools, instructions, no document in the prompt), and how a turn ends,
also when it fails. Look at `coauthor-chat-live-propose/backend/test/chat.test.ts` for the shape.

## The README of a sample

The README tells a person what the sample shows, how to run it, and how it works. Write short, plain sentences in the present
tense, and address the reader as "you". Write `CKEditor&nbsp;5`.

It has these sections, in this order (`scripts/check-samples.ts` checks the ones in bold):

1. The title and a paragraph that says what the sample shows, with a diagram when it helps.
2. **What you need**
3. **Run it**: numbered steps, then what to ask in the chat and what happens.
4. How it works, in one or more sections, such as "One chat turn".
5. **The files**: a table of the files of the sample, and of the files of `shared/` that it relies on.
6. Update to your setup: what to change to use the sample in your own application.
7. **Checks**
8. **Limits of the example**

## Add a sample

1. Name the folder `coauthor-<idea>`, in kebab case. npm finds it as a workspace by this name.
2. Copy [`coauthor-chat-live-propose`](coauthor-chat-live-propose), without `node_modules`. Set `name` in `package.json`,
   `BUNDLE_VERSION`, the ID of the document, and the names and texts of the made-up workspace.
3. Write the idea: the agent, its instructions and tools, the turn of the chat, and the example content. Remove what the idea does
   not need.
4. Write the tests (see Tests).
5. Write the README (see The README of a sample), and add a row for the sample to the table in [`README.md`](README.md).
6. Run `npm install`, then `npm run format`, `npm run lint`, `npm run typecheck` and `npm test`.
