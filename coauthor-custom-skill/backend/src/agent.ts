import { ToolLoopAgent, stepCountIs, tool, type LanguageModel, type ModelMessage } from 'ai';
import { agentLogHooks } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import type { SnapshotDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { z } from 'zod';

const MAX_AGENT_STEPS = 200;

const AGENT_INSTRUCTIONS = `You are a document assistant. The person has a document open in the editor. You answer questions about it and make the edits they ask for.
You work on a copy of the document through the document tools. Search and read the parts you need before you answer or edit.
For any fact about a product, call lookupProducts. Never invent a product, a SKU or a price.
Your edits do not reach the person's editor until they review them. Never say that a change is applied. Say what you changed.
The document of the current request is the source of truth. The person may have rejected edits that you proposed earlier.
When you finish, reply in plain text, in at most three sentences.`;

const PRODUCTS = [
  { sku: 'NW-1001', name: 'Trail backpack 30 L', price: '€89', weight: '1.1 kg', category: 'hiking' },
  { sku: 'NW-1002', name: 'Summit backpack 45 L', price: '€139', weight: '1.6 kg', category: 'hiking' },
  { sku: 'NW-2040', name: 'Ridge tent 2P', price: '€229', weight: '2.3 kg', category: 'camping' },
  { sku: 'NW-2055', name: 'Down sleeping bag −5 °C', price: '€179', weight: '1.2 kg', category: 'camping' },
  { sku: 'NW-3010', name: 'Merino base layer', price: '€59', weight: '0.2 kg', category: 'clothing' },
];

const BUSINESS_TOOLS = {
  lookupProducts: tool({
    description:
      'Look up products in the Northwind catalog: the SKU, the name, the current price and the weight. ' +
      'Use it for any product that the document should show; never invent one.',
    inputSchema: z.object({ category: z.enum(['hiking', 'camping', 'clothing']).optional() }),
    execute: async ({ category }) => PRODUCTS.filter(product => category === undefined || product.category === category),
  }),
};

export type AgentSession = Pick<SnapshotDocumentSession, 'tools' | 'instructions'>;

export interface ChatAgent {
  run(userMsg: string, history: ModelMessage[], session: AgentSession): Promise<{ text: string }>;
}

export class CatalogChatAgent implements ChatAgent {
  private readonly model: LanguageModel;

  constructor(model: LanguageModel) {
    this.model = model;
  }

  async run(userMsg: string, history: ModelMessage[], session: AgentSession): Promise<{ text: string }> {
    const agent = new ToolLoopAgent({
      model: this.model,
      instructions: `${AGENT_INSTRUCTIONS}\n\n${session.instructions}`,
      stopWhen: stepCountIs(MAX_AGENT_STEPS),
      tools: { ...BUSINESS_TOOLS, ...session.tools },
      ...agentLogHooks(),
    });

    const result = await agent.generate({
      messages: [...history, { role: 'user', content: userMsg }],
    });

    if (!result.text) {
      throw new Error('Agent finished without an answer.');
    }

    return { text: result.text };
  }
}
