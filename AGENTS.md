# AGENTS.md

Instructions for coding agents working in this repository. Each `coauthor-<idea>` folder is a sample of an AI feature built next to
CKEditor&nbsp;5 with Coauthor, and `shared/` holds what the samples have in common. A person reads a sample to learn one idea, so a
sample is small, simple, and like the other samples.

## Commands

Run them in the root, with Node.js 22.18 or later. All four pass before you finish: `npm run format`, `npm run lint`,
`npm run typecheck`, `npm test`.

`npm run lint` runs the linter, then `scripts/check-samples.ts`. Each message names the rule below that it checks.

`npm run pack-sample -- <sample>` packs a sample into `dist/<sample>.zip`, which you can give to someone. The package holds the
sample and the files of `shared/` that it uses, without this file and the configuration of the linter.

## Critical rules

| #   | When                                                | Do                                                                                                                                                                                                                   |
| --- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Writing code in a sample                            | Write only what the idea needs, and keep the sample small and like the others. No options, layers or helpers for later, and no clever syntax: the linter lists what it rejects                                       |
| 2   | Adding a part of the idea: the agent, a turn, a job | Make it a class that gets what it needs in its constructor, and create it where the server starts. Add no class only to wrap a few lines                                                                             |
| 3   | Writing or changing code                            | Add no comments, and leave the existing ones as they are                                                                                                                                                             |
| 4   | Writing something that is not about the idea        | Look for it in `shared/README.md` first, and use what is there                                                                                                                                                       |
| 5   | Two samples need the same code or styles            | Move it to `shared/`, and use it from both. Add a test in `shared/test/` when it has logic, and a row to `shared/README.md`                                                                                          |
| 6   | Importing                                           | Import `shared/` from `ckeditor5-ai-samples-shared/…`, and CKEditor&nbsp;5 from `ckeditor5` and `ckeditor5-premium-features`. Never import another sample                                                            |
| 7   | Styling the page                                    | Use the parts of `shared/frontend` and the classes of `workspace.css`. Style only what no other sample has, in a `.css` file of the sample. No `<style>`, `style` attribute or `element.style`                       |
| 8   | Using CKEditor&nbsp;5                               | Do it the way [its documentation](https://ckeditor.com/docs/ckeditor5/latest/) describes, and do not work around the editor. The page and the editor bundle use the same plugins                                     |
| 9   | Changing the editor plugins                         | Give `BUNDLE_VERSION` and the document ID new values                                                                                                                                                                 |
| 10  | Logging or handling an error in the backend         | Log with `logFlow()`. Let errors reach `handleErrors`, and catch one only when the sample shows what happens next                                                                                                    |
| 11  | Adding a package                                    | Add it only when the idea needs it. Use the version of `shared/package.json`, and the Node.js version of the root                                                                                                    |
| 12  | Writing a test                                      | Put it in `backend/test/*.test.ts`, with `node:test`, a `MockLanguageModelV4` and a fake Coauthor session: no keys and no network. Test what the idea adds                                                           |
| 13  | Adding a sample                                     | Name it `coauthor-<idea>`, copy the sample whose idea is closest, and add a row to the table in `README.md`                                                                                                          |
| 14  | Writing the README of a sample                      | Give it what a person needs to run and understand the sample, with the sections of the other READMEs: What you need, Run it, how it works, The files, Update to your setup, Checks, Limits of the example, Read more |
| 15  | A linter rule does not fit a file                   | Turn it off for that file in `.oxlintrc.json`, never with a comment in the code                                                                                                                                      |
| 16  | A value of `.env` is missing                        | Ask the person to fill in `.env`. Never ask for the value in the chat                                                                                                                                                |
| 17  | Answering a question about a sample                 | Take the answer from its README and its code, then from the documentation of CKEditor&nbsp;5 or Cloud Services. Never guess an API                                                                                   |

## Where to look

| I need to…                               | Read                                                                                                                        |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Know what each sample shows              | [`README.md`](README.md)                                                                                                    |
| Understand or run a sample               | Its `README.md`                                                                                                             |
| Find a shared part before I write my own | [`shared/README.md`](shared/README.md)                                                                                      |
| Use CKEditor&nbsp;5 or write a plugin    | [The documentation of CKEditor&nbsp;5](https://ckeditor.com/docs/ckeditor5/latest/)                                         |
| Use Cloud Services or an editor bundle   | [The documentation of Cloud Services](https://ckeditor.com/docs/cs/latest/)                                                 |
| Know what the linter checks              | [`.oxlintrc.json`](.oxlintrc.json), [`scripts/lint/`](scripts/lint), [`scripts/check-samples.ts`](scripts/check-samples.ts) |
