# Custom skill with Coauthor: your agent writes the markup of your own plugin

An AI chat next to CKEditor&nbsp;5 whose editor has a plugin of its own: a product card. Coauthor knows the built-in features of the
editor, but not your plugin, so without help an agent guesses its markup, and the editor check of Coauthor rejects the edit.

A custom skill fixes this. It is one Markdown file, `SKILL.md`, that shows the agent the markup of the product card and its rules. You
upload it once for your environment. From then on, the agent finds it in `getEditorGuidance`, next to the built-in skills, whenever the
editor of a session has the product card.

The chat works like [`coauthor-chat-snapshot`](../coauthor-chat-snapshot): the browser sends a snapshot of the document, the agent edits
it with the tools of Coauthor, and the person reviews each change in the Proposed changes panel.

## What you need

- **Node.js 22.18 or later.**
- **A Cloud Services environment with Coauthor turned on.** [Contact us](https://ckeditor.com/contact/) to turn it on.
- **A license key** that covers Comments, Track Changes and the Editing Toolkit.
- **An API key of a model provider:** Anthropic, OpenAI, Google, xAI or Amazon Bedrock.

## Run it

1. Copy `.env.example` to `.env`, and fill in your values. `.env.example` says where to find each one in the
   [Customer Portal](https://portal.ckeditor.com/).

2. Install the packages:

   ```sh
   npm install
   ```

3. Upload the editor bundle with the product card plugin. Coauthor checks the agent's edits with this copy of the editor. You do this once:

   ```sh
   npm run upload-bundle
   ```

4. Upload the skill of the product card. You do this once, and again after each change to `skill/SKILL.md`:

   ```sh
   npm run upload-skill
   ```

5. Start the example:

   ```sh
   npm start
   ```

6. Open [http://localhost:3000](http://localhost:3000), and ask in the chat:

   _Add a featured card for our lightest backpack under Hiking, and update the tent card to the price in the catalog._

   The agent looks up the products, adds a product card, and replaces the card of the tent with one that has the price of the catalog.
   The Proposed changes panel in the chat lists the changes. Click a change to see it in the document, then apply it, suggest it, or
   reject it.

## How the skill reaches the agent

Three parts meet in Coauthor. Each names the feature with the same key, `productCard`:

1. **The plugin** ([`editor/product-card.ts`](editor/product-card.ts)) adds the product card to the editor. In `init()`, it registers the
   feature with `AIEditorConfig#add()`, under the key `productCard`, with the option that shapes its markup: the allowed `variants`. The
   snapshot of the document carries this in its `editorConfig`.
2. **The editor bundle** holds the same plugin, so Coauthor can load the product card, and accepts its markup in the agent's edits.
3. **The skill** ([`skill/SKILL.md`](skill/SKILL.md)) says `configKey: productCard`. `npm run upload-skill` sends it with
   `PUT /skills/product-card`, signed with a backend token that has the `toolkit:admin` permission.

When the agent calls `getEditorGuidance`, Coauthor sees `productCard` in the editor of the session, and gives the agent the skill. The
agent then writes the card as the examples of the skill show it, with the SKU, the name and the price from `lookupProducts`.

Without the registration in the plugin, the agent treats the feature as absent and does not write the card, though the upload of the
skill still succeeds.

## The files

| File                                                 | What it holds                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`editor/product-card.ts`](editor/product-card.ts)   | The product card plugin, and its registration with `AIEditorConfig`                        |
| [`editor/plugins.ts`](editor/plugins.ts)             | The plugins that the browser editor and the editor bundle share, with the product card     |
| [`editor/bundle.ts`](editor/bundle.ts)               | The editor bundle that `npm run upload-bundle` builds and uploads                          |
| [`skill/SKILL.md`](skill/SKILL.md)                   | The skill: the markup of the product card, with examples and rules                         |
| [`backend/src/skills.ts`](backend/src/skills.ts)     | `CustomSkills`: uploads a skill to the environment                                         |
| [`scripts/upload-skill.ts`](scripts/upload-skill.ts) | `npm run upload-skill`: reads `skill/SKILL.md` and uploads it                              |
| [`backend/src/server.ts`](backend/src/server.ts)     | Starts the example: reads `.env`, picks the model, serves the page and `/chat`             |
| [`backend/src/chat.ts`](backend/src/chat.ts)         | One turn per message: open a session on the snapshot, run the agent, read the edits, close |
| [`backend/src/agent.ts`](backend/src/agent.ts)       | The agent loop, and `lookupProducts`, a stand-in for your product catalog                  |
| [`frontend/src/chat.ts`](frontend/src/chat.ts)       | The chat: sends the snapshot, shows the reply and the proposed changes                     |
| [`frontend/src/styles.css`](frontend/src/styles.css) | The look of the product card in the editor                                                 |

The assistant panel, the look of the page, the logs, the choice of the model, the Coauthor session on a snapshot, and Compare come from
[`shared/`](../shared), which all the samples use.

## Update to your setup

- **Your plugin.** Replace the product card in `editor/product-card.ts` with your own plugin, and register it with `AIEditorConfig#add()`
  under a key of your own. Pass the options that change its markup. Then give `BUNDLE_VERSION` in `editor/bundle-version.ts` a new value,
  and run `npm run upload-bundle` again.
- **Your skill.** Write `skill/SKILL.md` for your plugin: `configKey` is the key of the registration, the examples are exactly the HTML
  that your plugin produces, and the rules say what the examples do not show. Set `SKILL_NAME` in `scripts/upload-skill.ts` to the `name`
  of the skill, and run `npm run upload-skill`.
- **Your systems.** Replace `lookupProducts` in `backend/src/agent.ts` with the tools that your agent already has.

[Custom skills](https://ckeditor.com/docs/cs/latest/guides/ckeditor-ai/extensions/skills.html#write-the-skill-file) describes the format of
`SKILL.md`, and
[Registering custom features](https://ckeditor.com/docs/ckeditor5/latest/features/ai/ckeditor-ai-feature-understanding.html#registering-custom-features)
the registration in the plugin. CKEditor AI takes the same file, so one skill serves both products.

## Checks

```sh
npm run typecheck
npm test
```

The tests replace the model, the Coauthor session and the skill endpoint with fakes, so they need no keys.

## Limits of the example

- The skill applies to the whole environment, and a new upload replaces it at once for every agent. Try a change in another environment
  first.
- An environment keeps at most 50 custom skills, of at most 32 KiB each.
- The product card has no button in the toolbar: the agent adds it, and the person reviews it.
- Every chat turn opens a new session, which loads the editor in Cloud Services.
- Conversations are kept in memory, and lost when the backend stops.
