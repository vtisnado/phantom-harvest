// A small MCP client that starts the server over stdio and calls it, the way Kiro does.
// Usage (inside Docker):
//   npx tsx pipeline/mcp/client-check.ts                      lists the tools
//   npx tsx pipeline/mcp/client-check.ts get_weather '{"start":"2026-06-01","end":"2026-06-30"}'
// Output goes through redact(), so the key never prints.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { redact } from '../redact';

const [tool, rawArgs] = process.argv.slice(2);

const env: Record<string, string> = {};
for (const [k, v] of Object.entries(process.env)) if (typeof v === 'string') env[k] = v;

const transport = new StdioClientTransport({
  command: './node_modules/.bin/tsx',
  args: ['pipeline/mcp/server.ts'],
  env,
  stderr: 'inherit',
});
const client = new Client({ name: 'client-check', version: '0.0.1' });
await client.connect(transport);

const out = (text: string): void => {
  process.stdout.write(`${redact(text)}\n`);
};

try {
  const listed = await client.listTools();
  out(`tools: ${listed.tools.map((t) => t.name).join(', ')}`);
  if (tool) {
    const result = await client.callTool({ name: tool, arguments: rawArgs ? JSON.parse(rawArgs) : {} }, undefined, {
      timeout: 600_000,
    });
    const text = (result.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');
    out(`${result.isError ? 'ERROR' : 'OK'}\n${text}`);
  }
} finally {
  await client.close();
}
