import { createMCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';
import { SignJWT, type JWTPayload } from 'jose';

/** Your environment in Cloud Services, from `.env`. */
export type CoauthorEnvironment = {
  /** The address of Cloud Services, such as `https://your-organization.cke-cs.com`. */
  url: string;
  environmentId: string;
  accessKey: string;
};

/** A REST call to Coauthor. It returns the parsed JSON answer, and throws on an HTTP error. */
export type CoauthorRequest = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => Promise<T>;

/** The MCP connection of the agent: the tools that the example lets it use, and the instructions of Coauthor. */
export type CoauthorMcp = {
  tools: ToolSet;
  instructions: string;
  close(): Promise<void>;
};

const TOKEN_LIFETIME_SECONDS = 60 * 60;
const INSTRUCTIONS_URI = 'editor://instructions';

/** The address of Coauthor in your environment. The REST paths and `/mcp` come after it. */
export function toolkitUrl({ url, environmentId }: CoauthorEnvironment): string {
  return new URL(`/toolkit/v1/environments/${environmentId}`, url).href;
}

/**
 * Signs a backend token with the access key of the environment. `claims` says what the token allows, for example
 * `{ auth: { toolkit: { permissions, documents } } }`.
 */
export function signToolkitToken(
  { environmentId, accessKey }: CoauthorEnvironment,
  claims: JWTPayload,
  subject?: string,
): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const token = new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setAudience(environmentId)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + TOKEN_LIFETIME_SECONDS);

  return (subject ? token.setSubject(subject) : token).sign(new TextEncoder().encode(accessKey));
}

/** Returns the function that calls the REST API of Coauthor with the token that `getToken` gives. */
export function createCoauthorRequest(environment: CoauthorEnvironment, getToken: () => Promise<string>): CoauthorRequest {
  const baseUrl = toolkitUrl(environment);

  return async <T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' },
      body: body === undefined ? null : JSON.stringify(body),
    }).catch((error: Error) => {
      throw unreachable(baseUrl, error);
    });

    if (!response.ok) {
      throw new Error(`Coauthor ${method} ${path} failed (HTTP ${response.status}): ${await response.text()}`);
    }

    return response.status === 204 ? undefined as T : await response.json() as T;
  };
}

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
    throw unreachable(baseUrl, error);
  });

  try {
    const definitions = await client.listTools();
    const tools = client.toolsFromDefinitions({
      ...definitions,
      tools: definitions.tools.filter(tool => toolNames.includes(tool.name)),
    });

    // The instructions say how to read and edit a document with the tools. They come with the connection, or as a resource.
    const instructions = client.instructions ?? (await client.readResource({ uri: INSTRUCTIONS_URI }))
      .contents.map(content => 'text' in content ? content.text : '').join('\n');

    return { tools, instructions, close: () => client.close() };
  } catch (error) {
    await client.close();

    throw error;
  }
}

function unreachable(baseUrl: string, error: Error): Error {
  return new Error(`Could not reach Coauthor at ${baseUrl}: ${(error.cause as Error | undefined)?.message ?? error.message}`);
}
