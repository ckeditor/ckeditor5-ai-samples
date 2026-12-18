# CKEditor 5 AI samples

Samples of AI features built next to CKEditor&nbsp;5 with
[Coauthor](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html), the backend part of
the [Editing Toolkit](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-overview.html). With
Coauthor, your own agent reads and edits a CKEditor&nbsp;5 document on the server, and the editor checks each edit.

Each sample shows one idea, and you can run it. It is a folder of its own, with its own README, `.env.example`, backend, frontend
and editor bundle.

## The samples

| Sample                                                       | What it shows                                                                                                                               | Real-time collaboration | Guide                                                                                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`coauthor-chat-snapshot`](coauthor-chat-snapshot)           | An AI chat whose agent edits a snapshot with Coauthor. The person reviews the changes in the browser                                        | No                      | [Custom chat implementation](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-custom-chat.html)       |
| [`coauthor-chat-live`](coauthor-chat-live)                   | An AI chat whose agent edits the live document with Coauthor, next to several people at once                                                | Yes                     |                                                                                                                                                    |
| [`coauthor-chat-live-propose`](coauthor-chat-live-propose)   | An AI chat next to a live document. The person reviews the agent's changes before they reach the others                                     | Yes                     | [Private AI drafts](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-live-chat-proposed-changes.html) |
| [`coauthor-document-review`](coauthor-document-review)       | A custom review of a whole document against your own rules. Findings arrive in the application's own panel, and the person accepts each one | No                      | [Custom document review](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-document-review.html)       |
| [`coauthor-long-document-live`](coauthor-long-document-live) | One long live report with many owners: each person's agent edits only the sections of their team                                            | Yes                     | [Section ownership](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-section-ownership.html)          |
| [`coauthor-multi-editor`](coauthor-multi-editor)             | Three live editors on one page, each with its own document, and one AI chat whose agent edits all of them                                   | Yes                     | [Multiple editors](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-multiple-editors.html)            |
| [`coauthor-backend-agents`](coauthor-backend-agents)         | A backend job runs two agents over several live documents. A person reviews their suggestions later                                         | Yes                     | [Backend agent workflows](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-backend-agents.html)       |

Start with [`coauthor-chat-snapshot`](coauthor-chat-snapshot). It is the smallest sample, and it needs no real-time collaboration.

The parts that the samples share are in [`shared/`](shared): the setup of the backend, the logs, the calls to Coauthor, the look
of the page and the assistant panel. Each sample imports them as the package `ckeditor5-ai-samples-shared`.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** Coauthor is in early access. [Contact us](https://ckeditor.com/contact/)
  to turn it on.
- **A license key.** The README of each sample says which features the key covers.
- **An API key of a model provider:** Anthropic, OpenAI, Google, xAI or Amazon Bedrock.

## Run a sample

```sh
git clone https://github.com/ckeditor/ckeditor5-ai-samples.git
cd ckeditor5-ai-samples
npm install
cd coauthor-chat-snapshot
```

Then follow the README of the sample: you fill in `.env`, upload the editor bundle, and start the sample. `npm install` in the root
installs the packages of every sample, because the repository is an npm workspace.

## Give a sample to someone

```sh
npm run pack-sample -- coauthor-chat-snapshot
```

`dist/coauthor-chat-snapshot.zip` holds the sample with the files of `shared/` that it uses, so it runs outside this repository.
`.env` stays out.

## Checks

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
```

They run in every sample and in `shared/`. `npm run lint` runs the linter, and checks that each sample has the parts that
[`AGENTS.md`](AGENTS.md) asks for. `AGENTS.md` says how a sample looks and how to add one.

## Read more

- [Editing Toolkit](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-overview.html): Compare,
  Coauthor, and the guide of each use case.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.

## License

The code of the samples is available under the MIT License. CKEditor&nbsp;5 premium features and the Editing Toolkit need a commercial
license. For the details, see [`LICENSE.md`](LICENSE.md).
