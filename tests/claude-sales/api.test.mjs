import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInThisContext } from 'node:vm';
import ts from 'typescript';
import { createHash } from 'node:crypto';
const require=createRequire(import.meta.url);
const originalFetch=globalThis.fetch;
const env={...process.env};
let received;
let status=200;
let upstreamBody={ok:true};
globalThis.fetch=async(url,init)=>{
  assert.equal(url,'https://fixture.example.test/rest/v1/rpc/claude_sales_call');
  received=JSON.parse(init.body);
  assert.equal(init.headers.get('apikey'),'synthetic-server-key');
  return new Response(JSON.stringify(upstreamBody),{status});
};
function load(file,imports) {
  const source=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  runInThisContext(`(function(require,module,exports){${source}\n})`)(name=>name in imports?imports[name]:require(name),mod,mod.exports);
  return mod.exports;
}
try {
  process.env.SUPABASE_URL='https://fixture.example.test';
  process.env.SUPABASE_SECRET_KEY='synthetic-server-key';
  const helpers=load('app/lib/supabase-server.ts',{'server-only':{},'next/server':{NextResponse:{json:(data,init)=>new Response(JSON.stringify(data),init)}}});
  const {POST}=load('app/api/claude-sales/route.ts',{
    '../../lib/supabase-server':helpers,
    '../../lib/claude-mailbox':{syncClaudeMailbox:async()=>({processed:1})},
  });
  const token='n5claude_'+'a'.repeat(43);
  const make=(body,authorization=`Bearer ${token}`)=>new Request('https://local.example.test/api/claude-sales',{method:'POST',headers:{authorization},body:typeof body==='string'?body:JSON.stringify(body)});
  const body={tool:'search_leads',arguments:{limit:10}};
  process.env.CLAUDE_SALES_ENABLED='false';
  assert.equal((await POST(make(body))).status,503);
  assert.equal(received,undefined);
  process.env.CLAUDE_SALES_ENABLED='true';
  assert.equal((await POST(make(body,'Bearer wrong'))).status,401);
  assert.equal((await POST(make('{'))).status,400);
  assert.equal((await POST(make({tool:'search_leads',arguments:[]}))).status,400);
  assert.equal((await POST(make('a'.repeat(25001)))).status,413);
  assert.equal(received,undefined);
  assert.equal((await POST(make(body))).status,200);
  assert.equal(received.p_token_hash,createHash('sha256').update(token).digest('hex'));
  assert.equal(JSON.stringify(received).includes(token),false);
  assert.deepEqual(received.p_args,body.arguments);
  for(const [code,expected] of [['42501',403],['23505',400],['23514',400],['XX000',503]]) {
    status=400;upstreamBody={code,message:'Private database detail must not be returned'};
    const result=await POST(make(body));
    assert.equal(result.status,expected);
    assert.equal((await result.text()).includes(upstreamBody.message),false);
  }
  console.log('PASS: API disabled gate, authentication, JSON/size limits, hash-only forwarding, server key isolation, sanitised errors. No network requests.');
} finally {
  globalThis.fetch=originalFetch;
  for(const key of ['SUPABASE_URL','SUPABASE_SECRET_KEY','CLAUDE_SALES_ENABLED']) {
    if(env[key]===undefined)delete process.env[key];else process.env[key]=env[key];
  }
}
