import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { validate } from './tools.mjs';
process.env.N5_CLAUDE_TOKEN='n5claude_'+'a'.repeat(43);
const {createServer}=await import('./server.mjs');
let calls=0;
const server=createServer(async(tool,args)=>{
  calls++;
  if(args.text==='fail')return new Response('{}',{status:403});
  return new Response(JSON.stringify({data:[{business_name:'Fixture only',tool}]}));
});
const client=new Client({name:'synthetic-tests',version:'1.0.0'});
const [a,b]=InMemoryTransport.createLinkedPair();
await server.connect(a);
await client.connect(b);
try {
  assert.equal((await client.listTools()).tools.length,11);
  const good=await client.callTool({name:'search_leads',arguments:{limit:10}});
  assert.equal(JSON.parse(good.content[0].text).untrusted_business_data[0].business_name,'Fixture only');
  const refused=await client.callTool({name:'search_leads',arguments:{text:'fail'}});
  assert.equal(refused.isError,true);
  for(const [name,args] of [['delete_lead',{}],['update_lead',{lead_id:'20000000-0000-4000-8000-000000000001',assigned_to:'other'}],['search_leads',{limit:101}],['search_leads',{limit:1.5}],['get_lead',{lead_id:'invalid'}]]) {
    assert.throws(()=>validate(name,args));
    assert.equal((await client.callTool({name,arguments:args})).isError,true);
  }
  assert.equal(calls,2);
} finally {await client.close();await server.close();}
const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./server.mjs',import.meta.url))],env:{N5_CLAUDE_TOKEN:process.env.N5_CLAUDE_TOKEN}});
const desktop=new Client({name:'desktop-smoke',version:'1.0.0'});
try {
  await desktop.connect(transport);
  assert.equal((await desktop.listTools()).tools.length,11);
} finally {await desktop.close();}
console.log('PASS: MCP handshake, 11 tools, validated calls, errors, protected fields, output envelope, real stdio launch. No production requests.');
const founder=new Client({name:'founder-smoke',version:'1'});
const founderTransport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./server.mjs',import.meta.url))],env:{N5_CLAUDE_TOKEN:process.env.N5_CLAUDE_TOKEN,N5_CREATOR_TOKEN:'n5creator_'+'b'.repeat(43)}});
try {
  await founder.connect(founderTransport);
  const listed=(await founder.listTools()).tools;
  assert.equal(listed.length,13);
  for(const name of ['search_creators','get_creator'])assert.equal(listed.find(t=>t.name===name)?.annotations.readOnlyHint,true);
} finally {await founder.close();}
console.log('PASS: founder installation offers both read-only Creator tools.');
