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

/** The MCP connection of the agent: the tools that the example lets it use, and the instructions of Coauthor. */
export type CoauthorMcp = {
  tools: ToolSet;
  instructions: string;
  close(): Promise<void>;
};

const INSTRUCTIONS_URI = 'editor://instructions';

/**
 * Connects to the MCP server of Coauthor with `token`: a session token, or a backend token. The agent gets only the
 * tools in `toolNames`, so the example decides what the agent can do.
 */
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

    const instructions = client.instructions ?? (await client.readResource({ uri: INSTRUCTIONS_URI }))
      .contents.map(content => 'text' in content ? content.text : '').join('\n');

    return { tools, instructions, close: () => client.close() };
  } catch (error) {
    await client.close();

    throw error;
  }
}
