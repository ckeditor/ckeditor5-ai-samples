# AGENTS.md

This repository holds samples of AI features built next to CKEditor&nbsp;5 with Coauthor. Each sample is a small application of
its own: a backend with an AI agent, a page with the editor and an assistant panel, and an editor bundle for Cloud Services.

This file helps an agent in two jobs:

- helping a person who pulled the repository to understand a sample, run it, and take it into their own application: the sections
  up to [Use a sample in your application](#use-a-sample-in-your-application);
- changing a sample or adding one: the sections from [Commands](#commands) on.

This file holds no facts about a single sample, because the samples change. They are in the README of each sample. When you answer
a question about a sample, take the answer from its README and its code. When they do not say, look it up in the
[documentation of CKEditor&nbsp;5](https://ckeditor.com/docs/ckeditor5/latest/) or of
[Cloud Services](https://ckeditor.com/docs/cs/latest/), and do not guess an API.

## The samples

The table in [`README.md`](README.md) says what each sample shows. The samples differ in two choices, and the README of each sample
says which it makes:

- **What the agent edits.** On a _snapshot_, the browser sends a copy of the document with each message, and Coauthor works on that
  copy. On a _live_ document, Coauthor opens the document in Cloud Services, next to the people who edit it in real time.
- **How the edits reach the document.** They go into the document at once, as edits or as suggestions, or the person first reviews
  each change in the browser and applies, suggests or rejects it.

What every sample has in common is in [`shared/`](shared), and [`shared/README.md`](shared/README.md) lists it file by file.

## Read a sample

Start with the `README.md` of the sample: what it shows, a diagram of its parts, and the steps of one turn. Its table "The files"
names the file of each part. Then read the parts in this order. Each one leads to the next:

1. **The server**, `backend/src/server.ts`, which `npm start` runs: the routes, and below them how the backend starts: which values
   of `.env` it reads, which model and which Coauthor sessions it creates.
2. **One turn or one job:** from the message of the person, or from the start of a job, to the result. It opens the Coauthor
   session, runs the agent, and applies the edits or returns them to the browser.
3. **The agent:** its instructions, and its own tools next to the document tools of Coauthor.
4. **The page**, `frontend/index.html` and the code that it loads: the editor, its plugins and configuration, and the assistant
   panel. Then what the page sends with a message, and what it does with the reply.
5. **The editor plugins** in `editor/`, which the page and the editor bundle share.

A call into `ckeditor5-ai-samples-shared/…` leads to `shared/`. The tests in `backend/test/` show what the sample does, with a fake
model and a fake Coauthor session.

These words come back in the code and the READMEs:

| Word             | What it means                                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Coauthor session | The work of one agent on one document. The backend opens it, the agent edits its working copy, the backend closes it                      |
| Working copy     | The document as the agent has edited it so far, inside the session                                                                        |
| Apply            | The call with which the backend writes the working copy into the live document                                                            |
| Editor bundle    | The copy of the editor that Cloud Services runs to check and apply the edits of the agent. `npm run upload-bundle` uploads it             |
| `BUNDLE_VERSION` | The version of the editor bundle. The README of the sample says where it is                                                               |
| `DOCUMENT_ID`    | The ID of a document in Cloud Services, in a sample with real-time collaboration. A new ID starts a new document from the example content |

## Run a sample

A person needs:

- Node.js 22.18 or later;
- a Cloud Services environment with Coauthor turned on: [contact CKEditor](https://ckeditor.com/contact/) to turn it on;
- a license key that covers the features that the README of the sample lists under "What you need";
- an API key of a selected model provider.

Then, in the root of the repository and in the folder of the sample:

```sh
npm install
cd coauthor-<sample>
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
5. The README of the sample, under "Run it", says what to do on the page and what happens.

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
- The README of each sample says what to change, in "Update to your setup" or a section like it. In short:
  - **the editor:** the plugins in `editor/`, then a new `BUNDLE_VERSION` and `npm run upload-bundle`;
  - **the documents:** the sample works on fixed documents; an application names the document that the person has open, and the
    backend checks that the person may edit it;
  - **the users:** the sample trusts the person that the page names; an application takes the person from its sign-in, and
    `signEditorToken()` in `shared/backend/editor-token.ts` signs their token;
  - **the tools of the agent:** replace the made-up tools of the sample with your own systems;
  - **the model:** `MODEL_PROVIDER` and `MODEL` in `.env`, read by `createModel()` in `shared/backend/model.ts`.
- `ACCESS_KEY`, `API_SECRET` and `MODEL_API_KEY` stay in the backend. The page gets only what the backend sends to it.
- "Limits of the example" in each README lists what the sample leaves out, such as keeping conversations only in memory.

## Commands

From here on, this file is about changing the samples. Each sample shows one idea, and a person reads it to learn how to
build that idea, so a sample:

- looks like the other samples: it uses the UI of the shared package, and styles only the elements that only it has;
- uses CKEditor&nbsp;5 the way its documentation describes;
- is small, simple and consistent with the other samples: no clever syntax, and nothing that the idea does not need.

`npm run lint` checks most of the rules below. Each message of the linter names the section of this file that explains the rule.

Run these commands in the root of the repository, with Node.js 22.18 or later:

| Command                           | What it does                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm install`                     | Installs the packages of every sample and of `shared/`: the repository is an npm workspace |
| `npm run format`                  | Formats every file with Prettier                                                           |
| `npm run lint`                    | Runs the linter with the rules of the samples, then `scripts/check-samples.ts`             |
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
scripts/check-samples.ts    the checks that the linter cannot do: files, scripts, versions, styles, HTML and READMEs
scripts/lint/               the linter rules of this repository
```

`npm run pack-sample -- <sample>` packs a sample into `dist/<sample>.zip`, which you can give to someone. The package holds the
sample and the files of `shared/` that it uses, without `AGENTS.md` and the configuration of the linter.

- The README of a sample holds everything that a person needs to run it and to understand it.
- The code of a sample and of `shared/` has no comments for the linter, such as `oxlint-disable`. When a rule does not fit a file,
  turn it off for that file in `.oxlintrc.json`.

## The shared package

- Import the shared parts from the package, for example `ckeditor5-ai-samples-shared/backend/model`. Never import them with a relative
  path such as `../../shared/backend/model.js`.
- A sample imports nothing from another sample.
- Read [`shared/README.md`](shared/README.md) before you write code. It lists what each file of `shared/` holds. Use what is there
  before you write your own.
- When two samples have the same code, move it to `shared/`, and use it from both. Do this also when the code is already in another
  sample and your sample needs it.
- What the idea is about stays in the sample: the agent and its instructions, its own tools, domain checks, its own editor plugins,
  and the example content.
- Keep what goes to `shared/` general, add a test in `shared/test/` when it has logic, and add a row to `shared/README.md`.

## The shape of a sample

Every sample has these folders and files. Name the other files after what they hold:

```
coauthor-<idea>/
  README.md                  what the sample shows and how to run it (see The README of a sample)
  .env.example               every value of .env, with where to find it in the Customer Portal
  .gitignore                 node_modules/, dist/, .env
  package.json               the scripts below, and the same versions as the other samples
  tsconfig.json              the same as in the other samples
  backend/src/server.ts      the server, which npm start runs
  backend/test/              the tests, *.test.ts
  frontend/index.html        the page, which the server serves
  editor/                    the plugins of the editor, and the editor bundle for Cloud Services with its version
  scripts/upload-bundle.ts   uploads the editor bundle
```

`package.json` has these scripts, the same in every sample: `start` (`tsx backend/src/server.ts`), `typecheck` (`tsc --noEmit`),
`test` (`tsx --test backend/test/*.test.ts`) and `upload-bundle` (`tsx scripts/upload-bundle.ts`). `scripts/check-samples.ts`
checks the files above and these scripts.

Every sample has these parts. Its README names the file of each:

- **The server** builds the Express app in a function that takes what it needs as arguments, so that the tests can pass fakes. It
  adds the routes of `shared/backend/routes` that it needs, checks each body with `parseBody()` and a zod schema, and ends with
  `app.use(handleErrors)`. When it starts, it reads `.env` with `readEnv()`, creates the model with `createModel()`, and serves the
  page with `serveExample()`.
- **One turn or one job** opens the Coauthor session, runs the agent, and applies the edits or returns them to the browser.
- **The agent** is a `ToolLoopAgent` from `ai`, with `stopWhen: stepCountIs(…)` and `...agentLogHooks()`. Its tools use `tool()` and
  a zod `inputSchema`.
- **The page** creates the editor and the assistant, and talks to the backend.

The backend logs with `logFlow()` from `shared/backend/log`, not with `console.log()`.

## The look

Every sample has the same look: a made-up workspace with a sidebar, the document in the middle, and the assistant next to it. The
shared look is in `shared/frontend/workspace.css`, and the look of what only one sample has is in that sample.

- `frontend/index.html` has the markup of the other samples. Change only the names and texts of the made-up workspace.
- The page imports these styles:

  ```ts
  import 'ckeditor5/ckeditor5.css';
  import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
  import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
  ```

  It imports no other style of `shared/`. `scripts/check-samples.ts` checks it.

- Use the parts of `shared/frontend` before you build your own: `createAssistant()` for the assistant, `showPerson()` and
  `showPersonLinks()` for the people, `createRadioGroup()` for a choice in the top bar, `showEditorErrors()` for a problem with the
  editor, and the others that `shared/README.md` lists.
- A sample may add elements of its own, with the classes of `workspace.css`. When they need a look that `workspace.css` does not
  have, the sample adds a `.css` file of its own, imported after the styles above. It styles only the elements of the sample, and
  does not change the look of the shared parts.
- When a second sample needs the same styles, move them to `workspace.css`, and remove them from both samples.
- A sample has no `<style>`, no `style` attribute, and does not set `element.style`.

## CKEditor 5

Use CKEditor&nbsp;5 the way [its documentation](https://ckeditor.com/docs/ckeditor5/latest/) describes. When you are not sure how
to do something, look it up there, and do not work around the editor.

- Import from `ckeditor5` and `ckeditor5-premium-features`, never from `@ckeditor/ckeditor5-*` or from a `src/` folder.
- Create the editor with `ClassicEditor.create({ attachTo, licenseKey, plugins, … })`, and pass its errors to the handler of
  `showEditorErrors()`: `.catch(onEditorError)`.
- The plugins are in `editor/`, built from the presets of `shared/editor/presets.ts`, such as `STANDARD_CONTENT_PLUGINS` and
  `RTC_PLUGINS`. The page and the editor bundle use the same list, because Coauthor checks the edits of the agent with the editor
  bundle. The toolbar, images and tables use `STANDARD_TOOLBAR`, `STANDARD_IMAGE_CONFIG` and `STANDARD_TABLE_CONFIG`.
- The license key, the web socket URL, the bundle version and the ID of the document come from the backend. The page never holds a
  key.
- When you change the plugins, give `BUNDLE_VERSION` a new value, and also the ID of the document: a document in Cloud Services
  accepts only the bundle version that it started with.
- An editor plugin of a sample is a class that extends `Plugin`, with `static get pluginName()`, as the
  [framework documentation](https://ckeditor.com/docs/ckeditor5/latest/framework/index.html) shows.
- Cloud Services and its editor bundles: [their documentation](https://ckeditor.com/docs/cs/latest/).

## Simple code

A person reads a sample to learn one idea. Each line that is not about that idea is in the way.

- Keep a sample small and consistent with the other samples. Write only what the idea needs: no options, settings, layers, helpers
  or classes for later, and no handling of a case that the example never meets.
- Write object-oriented code, as the other samples do: each part of the idea, such as the agent, one turn of the chat, a job or a
  store, is a class that gets what it needs in its constructor, and the start of the server creates them. Add a class only for a
  part of the idea, not to wrap a few lines. An interface is fine when the tests pass a fake through it.
- Add no comments. Leave the comments that are in the code as they are. A person adds a comment when one is needed.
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
- A package that `shared/package.json` also lists has the same version as there.
- A sample needs the same Node.js as the root: `engines.node` in its `package.json` is the same as in the root `package.json`, and
  its README says "Node.js 22.18 or later" under "What you need".
- Add a package only when the idea needs it, and not when a few lines of code do the same.

`scripts/check-samples.ts` checks the versions of the packages and of Node.js.

## Tests

The tests of a sample are in `backend/test/*.test.ts`. They use `node:test` and `node:assert/strict`, and need no keys and no
network:

- the model is a `MockLanguageModelV4` from `ai/test`, with the replies and tool calls of the test;
- the Coauthor session is a fake class in the test, which implements the interface that the backend takes;
- the backend runs on port 0, and the test calls it with `fetch()`.

Test what the idea adds: its routes, what its agent gets (tools, instructions, no document in the prompt), and how a turn or a job
ends, also when it fails. Look at the tests of the other samples for the shape.

## The README of a sample

The README tells a person what the sample shows, how to run it, and how it works. Write short, plain sentences in the present
tense, and address the reader as "you". Write `CKEditor&nbsp;5`.

It has these sections, in this order (`scripts/check-samples.ts` checks the ones in bold):

1. The title and a paragraph that says what the sample shows, with a diagram when it helps. Say whether the agent works on a
   snapshot or on the live document, and how its edits reach the document.
2. **What you need**
3. **Run it**: numbered steps, then what to do on the page and what happens.
4. How it works, in one or more sections, such as "One chat turn".
5. **The files**: a table of the files of the sample, and of the files of `shared/` that it relies on.
6. Update to your setup: what to change to use the sample in your own application, including where `BUNDLE_VERSION` and the IDs of
   the documents are.
7. **Checks**
8. **Limits of the example**

## Add a sample

1. Name the folder `coauthor-<idea>`, in kebab case. npm finds it as a workspace by this name.
2. Copy the sample whose idea is closest to yours, without `node_modules`. Set `name` in `package.json`, `BUNDLE_VERSION`, the IDs of
   the documents, and the names and texts of the made-up workspace.
3. Write the idea: the agent, its instructions and tools, the turn of the chat or the job, and the example content. Remove what the
   idea does not need.
4. Write the tests (see Tests).
5. Write the README (see The README of a sample), and add a row for the sample to the table in [`README.md`](README.md).
6. Run `npm install`, then `npm run format`, `npm run lint`, `npm run typecheck` and `npm test`.
