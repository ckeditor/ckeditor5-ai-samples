# CKEditor 5 AI samples

Samples of AI features built next to CKEditor&nbsp;5 with
[Coauthor](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html), the backend part of
the [Editing Toolkit](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-overview.html).

These samples are written in TypeScript and built on the [Vercel AI SDK](https://ai-sdk.dev/docs) to show one concrete agent setup.
Coauthor works with any agent loop or harness, so you can bring the same pattern to your own integration.

## The samples

| Sample                                                                   | What it shows                                                                                                                               | Real-time collaboration | Guides                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`coauthor-chat-snapshot`](coauthor-chat-snapshot/README.md)             | An AI chat whose agent edits a snapshot with Coauthor. The person reviews the changes in the browser                                        | No                      | [Custom chat implementation](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-custom-chat.html)                                                                                                                                        |
| [`coauthor-chat-live`](coauthor-chat-live/README.md)                     | An AI chat whose agent edits the live document with Coauthor, next to several people at once                                                | Yes                     | [Custom chat implementation](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-custom-chat.html), [Parallel agents](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-parallel-agents.html) |
| [`coauthor-chat-live-propose`](coauthor-chat-live-propose/README.md)     | An AI chat next to a live document. The person reviews the agent's changes before they reach the others                                     | Yes                     | [Private AI drafts](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-live-chat-proposed-changes.html)                                                                                                                                  |
| [`coauthor-document-review`](coauthor-document-review/README.md)         | A custom review of a whole document against your own rules. Findings arrive in the application's own panel, and the person accepts each one | No                      | [Custom document review](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-document-review.html)                                                                                                                                        |
| [`coauthor-long-document-live`](coauthor-long-document-live/README.md)   | One long live report with many owners: each person's agent edits only the sections of their team                                            | Yes                     | [Section ownership](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-section-ownership.html), [Long documents](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-long-document.html)       |
| [`coauthor-multi-editor`](coauthor-multi-editor/README.md)               | Three live editors on one page, each with its own document, and one AI chat whose agent edits all of them                                   | Yes                     | [Multiple editors](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-multiple-editors.html)                                                                                                                                             |
| [`coauthor-backend-agents`](coauthor-backend-agents/README.md)           | A backend job runs two agents over several live documents. A person reviews their suggestions later                                         | Yes                     | [Backend agent workflows](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/use-cases/editing-toolkit-backend-agents.html)                                                                                                                                        |
| [`coauthor-ckeditor-ai-context`](coauthor-ckeditor-ai-context/README.md) | A backend agent reads recent documents with Coauthor and keeps a context of CKEditor AI up to date. Quick Actions and Review then follow it | Yes                     | [Context library](https://ckeditor.com/docs/cs/latest/guides/ckeditor-ai/context-library.html)                                                                                                                                                                                      |

Start with [`coauthor-chat-snapshot`](coauthor-chat-snapshot/README.md). It is the smallest sample, and it needs no real-time
collaboration.

The parts that the samples share are in [`shared/`](shared/README.md): the setup of the backend, the logs, the calls to Coauthor,
the look of the page and the assistant panel. Each sample imports them as the package `ckeditor5-ai-samples-shared`.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** Coauthor is in early access. [Contact us](https://ckeditor.com/contact/)
  to turn it on.
- **A license key.** The README of each sample says which features the key covers.
- **An API key of a model provider.** Coauthor works with any model provider. In these samples, you can use Anthropic, OpenAI,
  Google, or any other [Vercel AI SDK provider](https://ai-sdk.dev/providers/ai-sdk-providers).

## Run a sample

```sh
git clone https://github.com/ckeditor/ckeditor5-ai-samples.git
cd ckeditor5-ai-samples
npm install
cd coauthor-chat-snapshot
```

Then follow the README of the sample: you fill in `.env`, upload the editor bundle, and start the sample. `npm install` in the root
installs the packages of every sample, because the repository is an npm workspace.

## Read more

- [Editing Toolkit](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-overview.html): Compare,
  Coauthor, and the guide of each use case.
- [Coauthor (CKEditor MCP)](https://ckeditor.com/docs/ckeditor5/latest/features/editing-toolkit/editing-toolkit-coauthor.html): how
  an agent reads and edits documents on the server.

## License

The code of the samples is available under the MIT License. CKEditor&nbsp;5 premium features and the Editing Toolkit need a commercial
license. For the details, see [`LICENSE.md`](LICENSE.md).
