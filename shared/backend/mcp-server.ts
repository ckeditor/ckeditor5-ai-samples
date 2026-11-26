import { toNodeHandler, type NodeIncomingMessageLike } from '@modelcontextprotocol/node';
import { Server, createMcpHandler, type CallToolResult, type Tool } from '@modelcontextprotocol/server';
import type { RequestHandler } from 'express';

export type { CallToolResult, Tool };

export type McpTools = {
  instructions?: string;
  tools: readonly Tool[];
  call(name: string, args: Record<string, unknown> | undefined): Promise<CallToolResult>;
};

export function serveMcpTools(name: string, mcp: McpTools): RequestHandler {
  const handler = createMcpHandler(() => {
    const server = new Server({ name, version: '1.0.0' }, { capabilities: { tools: {} }, instructions: mcp.instructions });

    server.setRequestHandler('tools/list', () => ({ tools: [...mcp.tools] }));
    server.setRequestHandler('tools/call', request => mcp.call(request.params.name, request.params.arguments));

    return server;
  });
  const respond = toNodeHandler(handler, { onerror: error => console.error('The MCP request failed.', error) });

  return (request, response) => {
    void respond(request as unknown as NodeIncomingMessageLike, response);
  };
}

export function toolResult(text: string, structuredContent?: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text }], ...(structuredContent ? { structuredContent } : {}) };
}

export function toolError(text: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text }] };
}

export function stringArgument(args: Record<string, unknown> | undefined, name: string): string {
  const value = args?.[name];

  if (typeof value !== 'string' || value === '') {
    throw new Error(`The call needs \`${name}\` as a string.`);
  }

  return value;
}
