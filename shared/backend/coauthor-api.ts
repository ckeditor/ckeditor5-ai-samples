import { createMCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';
import { toolkitUrl, unreachableCoauthor, type CoauthorEnvironment } from './coauthor-rest.js';

export {
  COAUTHOR_DOCUMENT_TOOLS,
  applySession,
  createCoauthorRequest,
  signToolkitToken,
  toolkitUrl,
  type CoauthorEnvironment,
  type CoauthorRequest,
} from './coauthor-rest.js';

export type CoauthorMcp = {
  tools: ToolSet;
  instructions: string;
  close(): Promise<void>;
};

const INSTRUCTIONS_URI = 'editor://instructions';

export async function connectCoauthorMcp(
  environment: CoauthorEnvironment,
  { token, clientName, toolNames }: { token: string; clientName: string; toolNames: readonly string[] },
): Promise<CoauthorMcp> {
  const baseUrl = toolkitUrl(environment);
  const client = await createMCPClient({
    clientName,
    transport: { type: 'http', url: `${baseUrl}/mcp`, headers: { Authorization: `Bearer ${token}` } },
  }).catch((error: Error) => {
    throw unreachableCoauthor(baseUrl, error);
  });

  try {
    const definitions = await client.listTools();
    const tools = client.toolsFromDefinitions({
      ...definitions,
      tools: definitions.tools.filter(tool => toolNames.includes(tool.name)),
    });

    const instructions =
      client.instructions ??
      (await client.readResource({ uri: INSTRUCTIONS_URI })).contents.map(content => ('text' in content ? content.text : '')).join('\n');

    return { tools, instructions, close: () => client.close() };
  } catch (error) {
    await client.close();

    throw error;
  }
}
