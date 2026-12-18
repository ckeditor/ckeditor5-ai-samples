import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const url = `http://localhost:${process.env.PORT ?? 3000}/mcp`;
const client = new Client({ name: 'smoke', version: '1.0.0' });

await client.connect(new StreamableHTTPClientTransport(new URL(url))).catch(error => {
  console.error(`Could not connect to ${url}: ${error.message}. Is the example running (npm start)?`);
  process.exit(1);
});

async function call(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as Array<{ type: string; text?: string }>).map(part => part.text ?? '').join('\n');

  console.log(`\n${name}${result.isError ? ' (refused)' : ''}\n${text.length > 600 ? `${text.slice(0, 600)}…` : text}`);

  if (result.isError) {
    process.exit(1);
  }

  return (result.structuredContent ?? {}) as Record<string, unknown>;
}

const { tools } = await client.listTools();

console.log(`Connected to ${url}. Tools: ${tools.map(tool => tool.name).join(', ')}`);

await call('list_sections', {});

const { session } = await call('open_section', { sectionId: 'executive-summary' });

await call('readDocument', { session });
await call('editDocument', { session, edits: [{ oldString: 'operating margin of 2.1%', newString: 'operating margin of 3.4%' }] });
await call('save_section', { session });

console.log('\nDone. Open the page of the example: the executive summary has the change as a suggestion.');
await client.close();
