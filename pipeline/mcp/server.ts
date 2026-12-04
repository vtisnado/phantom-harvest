// MCP server (stdio) exposing the three data sources to Kiro.
// STDOUT carries only JSON-RPC. Do not use console.log anywhere in this tree.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { HttpClient } from '../http';
import { NEWS_QUERY } from '../gdelt';
import { getMarket, getNews, getWeather, runTool } from './tools';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const year = z.number().int().min(1990).max(2100);

const server = new McpServer({ name: 'phantom-harvest-data', version: '0.1.0' });
const http = new HttpClient();

server.registerTool(
  'get_weather',
  {
    description:
      'Open-Meteo historical weather for Story County, Iowa: daily rain and evapotranspiration in inches. Returns values and the request URL.',
    inputSchema: { start: date, end: date },
  },
  ({ start, end }) => runTool(() => getWeather(http, start, end)),
);

server.registerTool(
  'get_market',
  {
    description:
      'USDA NASS QuickStats corn data. kind "price": Iowa monthly price received ($/bu). kind "yield": Story County yearly yield (bu/acre). Returns values and the request URL. Needs NASS_API_KEY on the server.',
    inputSchema: { kind: z.enum(['price', 'yield']), fromYear: year, toYear: year },
  },
  ({ kind, fromYear, toYear }) => runTool(() => getMarket(http, kind, fromYear, toYear)),
);

server.registerTool(
  'get_news',
  {
    description:
      'GDELT news index: daily article counts and a few article links for a query. Archive starts 2017-01-01. Requests are paced 10 s apart and can wait up to 140 s when GDELT throttles.',
    inputSchema: { query: z.string().min(1).default(NEWS_QUERY), start: date, end: date },
  },
  ({ query, start, end }) => runTool(() => getNews(http, query, start, end)),
);

await server.connect(new StdioServerTransport());
