import { ToolLoopAgent, stepCountIs, type LanguageModel, type ModelMessage } from 'ai';
import { agentLogHooks } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import { EDITORS } from '../../editor/editors.js';
import type { CoauthorConnection } from './coauthor.js';
import type { ChatRequest } from './types.js';

const MAX_AGENT_STEPS = 200;

const AGENT_INSTRUCTIONS = `You are a document assistant. The person works on one piece of work that is split into ${EDITORS.length} documents. Each document is in its own editor on the page:
${EDITORS.map(editor => `- ${editor.title} (document ID \`${editor.documentId}\`): ${editor.description}`).join('\n')}
You answer questions about the documents and make the edits the person asks for.
To read or edit a document, call openSession with its document ID, then pass the session to the document tools. Open a session only on a document that the request needs. A request can need several documents, for example to read one and write another: open a session on each. Open every session anew for each request.
If you cannot tell which document the person means, ask. The editor that the person worked in last is a hint, not a rule.
Each editor accepts its own kind of content. An editor rejects a write that it does not support: then say what the editor cannot hold, or give the content a form that it can hold.
The backend writes all your edits into the documents right after you finish, before the person reads your reply. A session says that apply and finish are yours to call: here they are not. The backend calls them for you, so you have no such tool and need none. Never tell the person that an edit may not be applied. Say what you changed, and in which document. Other people and their assistants may edit the documents at the same time.
The documents are the source of truth. The person may have rejected suggestions that you made earlier.
When you finish, reply in plain text, in at most three sentences.`;

/**
 * Runs one tool-calling agent loop across all editors on the page using Coauthor's
 * `openSession` and document tools.
 */
export class MultiEditorAgent {
  private readonly model: LanguageModel;

  constructor(model: LanguageModel) {
    this.model = model;
  }

  async run(request: ChatRequest, history: ModelMessage[], coauthor: CoauthorConnection): Promise<{ text: string }> {
    const focused = EDITORS.find(editor => editor.id === request.focusedEditor);
    const agent = new ToolLoopAgent({
      model: this.model,
      instructions: `${AGENT_INSTRUCTIONS}\n\n${coauthor.instructions}`,
      stopWhen: stepCountIs(MAX_AGENT_STEPS),
      tools: coauthor.tools,
      ...agentLogHooks(),
    });

    const result = await agent.generate({
      messages: [...history, {
        role: 'user',
        content: focused ? `${request.userMsg}\n\n[The person worked last in the editor "${focused.title}".]` : request.userMsg,
      }],
    });

    if (!result.text) {
      throw new Error('Agent finished without an answer.');
    }

    return { text: result.text };
  }
}
