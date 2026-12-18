# CKEditor 5 AI samples

Samples of AI features built next to CKEditor&nbsp;5. Each sample is a folder of its own, with its own README, `.env.example`,
backend, frontend and editor bundle.

| Sample                                                       | What it shows                                                                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [`coauthor-chat-snapshot`](coauthor-chat-snapshot)           | An AI chat whose agent edits a snapshot with Coauthor. The person reviews the changes in the browser                                        |
| [`coauthor-chat-live`](coauthor-chat-live)                   | An AI chat whose agent edits the live document with Coauthor, next to several people at once                                                |
| [`coauthor-chat-live-propose`](coauthor-chat-live-propose)   | An AI chat next to a live document. The person reviews the agent's changes before they reach the others                                     |
| [`coauthor-document-review`](coauthor-document-review)       | A custom review of a whole document against your own rules. Findings arrive in the application's own panel, and the person accepts each one |
| [`coauthor-long-document-live`](coauthor-long-document-live) | One long live report with many owners: each person's agent edits only the sections of their team                                            |
| [`coauthor-multi-editor`](coauthor-multi-editor)             | Three live editors on one page, each with its own document, and one AI chat whose agent edits all of them                                   |
| [`coauthor-backend-agents`](coauthor-backend-agents)         | A backend job runs two agents over several live documents. A person reviews their suggestions later                                         |
| [`coauthor-custom-skill`](coauthor-custom-skill)             | Your own editor plugin, a product card, and a custom skill that teaches the agent its markup                                                |

The parts that the samples share are in [`shared/`](shared): the setup of the backend, the logs, the calls to Coauthor, the look
of the page and the assistant panel. Each sample imports them as the package `ckeditor5-ai-samples-shared`.

## Run a sample

```sh
npm install
cd coauthor-chat-snapshot
```

Then follow the README of the sample. `npm install` in the root installs the packages of every sample, because the repository is an
npm workspace.

## Give a sample to someone

```sh
npm run pack-sample -- coauthor-chat-snapshot
```

`dist/coauthor-chat-snapshot.zip` holds the sample with its own copy of `shared/`, so it runs outside this repository. `.env` stays
out.

## Checks

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
```

They run in every sample and in `shared/`. `npm run lint` checks the rules of [`AGENTS.md`](AGENTS.md), which says how a sample
looks and how to add one.
