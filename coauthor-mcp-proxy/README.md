# Coauthor behind your MCP server

An application keeps a report as sections, each edited in its own CKEditor&nbsp;5, without real-time collaboration. It has an MCP
server of its own, so an agent such as Claude Cowork or Claude Code can work with the report. The server offers the tools of the
application, and passes on the document tools of Coauthor. The agent connects to one server.

```mermaid
flowchart LR
    Agent["AI Agent<br/>(Claude Code, etc.)"]

    subgraph Server["Your MCP Server (/mcp)"]
        direction TB
        AppTools["<b>App tools (SectionTools)</b><br/>• list_sections<br/>• open_section<br/>• save_section<br/>• discard_section"]
        DocTools["<b>Document tools (ForwardedTools)</b><br/>• readDocument, searchDocument<br/>• editDocument, rewriteBlocks<br/>• readComments, readSuggestions<br/>• validateHtml, …"]
    end

    Store[("Section Store<br/>(sections)")]
    Coauthor["CKEditor Coauthor<br/>(Cloud Services)"]

    Agent -- "MCP (all tools)" --> Server
    AppTools -- "read / write" --> Store
    AppTools -- "REST (open / apply / close)" --> Coauthor
    DocTools -- "MCP (per-session token)" --> Coauthor
```

The agent's edits reach the report as suggestions. A person accepts or rejects each one on the page of the report. The page shows
all the sections at once, each in its own editor.

## What you need

- **Node.js 22 or later.**
- **A Cloud Services environment with Coauthor turned on.**
- **A license key** that covers Comments, Track Changes and the Editing Toolkit.
- **An MCP client with a model**, such as [Claude Code](https://claude.com/product/claude-code). The example has no model of its own.

## Run it

1. Copy `.env.example` to `.env`, and fill in your values. `.env.example` says where to find each one in the
   [Customer Portal](https://portal.ckeditor.com/).

2. Install the packages:

   ```sh
   npm install
   ```

3. Upload the editor bundle. Coauthor loads a section and checks the agent's edits with this copy of the editor. You do this once:

   ```sh
   npm run upload-bundle
   ```

4. Start the example:

   ```sh
   npm start
   ```

   It serves the page of the report at [http://localhost:3000](http://localhost:3000) and the MCP server at
   `http://localhost:3000/mcp`. It also writes `.mcp.json`, which names the MCP server for Claude Code.

5. Check the setup without a model. The script makes one fixed edit through the MCP server:

   ```sh
   npm run smoke
   ```

   On the page, the executive summary now shows the change of `2.1%` to `3.4%` as a suggestion.

6. Connect an MCP client with a model, as [Connect an MCP client](#connect-an-mcp-client) says. With Claude Code, start it in
   this folder, in another terminal, and allow the `report-app` server when it asks:

   ```sh
   claude
   ```

   Then ask:

   _Update the executive summary to report a FY2025 operating margin of 3.4% (target range 1.8% to 4.6%)._

   The agent lists the sections, opens the executive summary, and edits it. After `save_section`, the page shows the suggestions of
   "AI assistant (Sarah Bennett)".

7. To see the review card under the answer, connect ChatGPT or Claude through a tunnel, as
   [From a chat app in the cloud](#from-a-chat-app-in-the-cloud) says, and ask the same.

## Connect an MCP client

The MCP server is at `http://localhost:3000/mcp`. It speaks Streamable HTTP and takes no token.

### On your computer

A client on the same computer connects to `localhost`, so you need no tunnel and no public address.

- **Claude Code.** `npm start` writes `.mcp.json` in this folder, so Claude Code finds the server when you start it here.
- **Claude Desktop.** Claude Desktop starts each local MCP server itself and talks to it over stdio. To reach an HTTP server, it
  needs a bridge, such as [`mcp-remote`](https://www.npmjs.com/package/mcp-remote). Open Settings → Developer → Edit Config, add
  the server to `claude_desktop_config.json`, and then quit and open Claude Desktop again:

  ```json
  {
    "mcpServers": {
      "report-app": { "command": "npx", "args": ["-y", "mcp-remote", "http://localhost:3000/mcp"] }
    }
  }
  ```
- **No model.** [MCP Inspector](https://github.com/modelcontextprotocol/inspector) lists the tools and calls them one at a time.
  Start it with `npx @modelcontextprotocol/inspector`, and connect to `http://localhost:3000/mcp` with the Streamable HTTP
  transport.

### From a chat app in the cloud

Claude Cowork, the chat on claude.ai and ChatGPT call a custom connector from their own servers, not from your computer. They
cannot reach `localhost`: the MCP server must have a public HTTPS address.

1. Open a tunnel to port 3000. For example, with [`cloudflared`](https://github.com/cloudflare/cloudflared):

   ```sh
   cloudflared tunnel --url http://localhost:3000
   ```

   It prints an address such as `https://<random-words>.trycloudflare.com`. The address changes each time you start the tunnel.
2. In Claude, open Settings → Connectors → Add custom connector. Give the address followed by `/mcp`, with no OAuth. In ChatGPT,
   turn on Developer mode in Settings → Apps & Connectors → Advanced, create a connector with the address followed by `/mcp`, and
   choose No authentication. Both need a plan or a workspace that allows custom connectors.

After `save_section`, a chat app that supports [MCP Apps](https://modelcontextprotocol.io/docs/extensions/apps), such as ChatGPT or
Claude, shows a review card under the answer: the section, its open suggestions, and a button that opens the section on the page.

The MCP server has no sign-in. While the tunnel is open, anybody with its address can read and edit the report and open sessions
in your Coauthor environment. Keep the address to yourself, and stop the tunnel after the test. If your company does not allow
tunnels, use a client on your computer.

## One task

1. The agent calls `list_sections`. The application answers with all sections of the report.
2. The agent calls `open_section`. The application opens a Coauthor session on a copy of the section:
   `POST /sessions` with an `uploaded` target, in suggest mode. The copy holds the HTML, the comments and the suggestions of the
   section. Coauthor answers with a token that works for this session only. The application connects to the MCP server of
   Coauthor with that token, and gives the agent the `session`.
3. The agent reads and edits with the tools of Coauthor, and passes the `session` to each of them. The application sends each call
   through the connection of that session, and returns the answer as it came. Coauthor checks each edit against the editor
   bundle, so the agent corrects a rejected edit itself.
4. The agent calls `save_section`. The application applies the edits (`POST /sessions/{id}/apply`), reads the changed document
   (`GET /sessions/{id}/document`), stores it in place of the section, and closes the connection and the session.
5. Or the agent calls `discard_section`. The application closes the session. The section stays as it was.

The agent can hold several sections at once, each in its own session. A session expires 15 minutes after `open_section`.

## The files

| File                                             | What it holds                                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| [`backend/src/server.ts`](backend/src/server.ts) | Starts the example: reads `.env`, serves the MCP server and the page                       |
| [`backend/src/mcp.ts`](backend/src/mcp.ts)       | The MCP server: the tools of the application, then the tools of Coauthor                   |
| [`backend/src/tools.ts`](backend/src/tools.ts)   | `list_sections`, `open_section`, `save_section` and `discard_section`                      |
| [`backend/src/forward.ts`](backend/src/forward.ts) | The Coauthor tools that the application passes on, with `session` added to each schema     |
| [`backend/src/coauthor.ts`](backend/src/coauthor.ts) | The session lifecycle: open, apply, close, tokens, and per-session MCP connections         |
| [`backend/src/review-card.ts`](backend/src/review-card.ts) | The review card as an MCP resource, and its data from the suggestions of the session |
| [`card/card.ts`](card/card.ts) | The review card that the chat app shows with MCP Apps. `card/build.ts` bundles it into one HTML file |
| [`fixtures/report.ts`](fixtures/report.ts)       | The sections of the report, and the people                                                 |
| [`editor/plugins.ts`](editor/plugins.ts)         | The plugins that the page and the editor bundle share                                      |
| [`scripts/smoke.ts`](scripts/smoke.ts)           | The check of step 5                                                                        |

The store of the sections, the page of the report and the MCP server over HTTP live in [`shared/`](../shared).

## What the agent gets

- **The tools of Coauthor as Coauthor lists them.** The application passes on the names, the descriptions and the schemas, and
  returns each answer unchanged. It adds `session` to the schema of a tool that has none. They change with Coauthor, and you
  maintain no copy. To read them, the application opens a session on the first section when it starts, and closes it at once.
- **Only the tools that you choose.** `FORWARDED_TOOLS` in `backend/src/forward.ts` names them. The application keeps
  `openSession`, `apply` and `finish` to itself: it opens the session in `open_section`, and applies and closes it in
  `save_section`.
- **Coauthor's instructions.** The server passes on the instructions of Coauthor as they came.
- **A token for each session, which the agent never sees.** The token from `POST /sessions` works for that session only, so a call
  of the agent reaches only a section that it opened. The backend token, which opens, applies and closes the sessions, allows
  suggest mode only.

## Update to your setup

- **Your editor.** Put the plugins of your own editor in `editor/plugins.ts`. Then give `BUNDLE_VERSION` in
  `editor/bundle-version.ts` a new value, and run `npm run upload-bundle` again.
- **Your storage.** Replace the store of the sections with your database. `toUploadedDocument()` and `fromUploadedDocument()` in
  [`shared/backend/uploaded-document.ts`](../shared/backend/uploaded-document.ts) map what your editor saves to what Coauthor
  takes and returns.
- **Your tools.** Replace the tools in `backend/src/tools.ts` with the tools of your application. Keep the three steps: open a
  session and return its ID, let the agent edit, then apply and store.
- **Your people.** The example has no sign-in. Sign the person in at your MCP server, and use an actor of your own in
  `fixtures/report.ts`: the actor is the author of the agent's suggestions.

## Checks

```sh
npm run typecheck
npm test
```

The tests replace Coauthor with a fake, so they need no keys.

## Limits of the example

- The MCP server has no sign-in, so run it on your own computer only. Stop a tunnel to it after the test.
- The sections live in memory. They start again from `fixtures/report.ts` with the backend.
- Sections are not locked while the agent edits them: if you edit a section in the browser before the agent calls `save_section`,
  the agent's save overwrites your in-flight edits. In production, add section locking or use real-time collaboration so the agent
  can edit alongside people.
- The first save of a section changes some markup that nobody edited: Coauthor returns the HTML as the editor writes it.
- One change of a sentence becomes several suggestions, one for each part that changed.
