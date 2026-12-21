import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInThisContext } from 'node:vm';
import ts from 'typescript';
import { createHash } from 'node:crypto';
import {creatorTools,validateCreator} from '../../integrations/claude-desktop/creator-tools.mjs';
const require=createRequire(import.meta.url);
const originalFetch=globalThis.fetch;
const env={...process.env};
let received;
let status=200;
let upstreamBody={ok:true};
globalThis.fetch=async(url,init)=>{
  if(url.includes('/storage/v1/object/sign/')) {
    assert.equal(new URL(url).pathname,'/storage/v1/object/sign/creator-uploads/profile-photos/fixture/photo.png');
    assert.equal(JSON.parse(init.body).expiresIn,900);
    return Response.json({signedURL:'/object/sign/creator-uploads/profile-photos/fixture/photo.png?token=fixture'});
  }
  assert(['https://fixture.example.test/rest/v1/rpc/claude_sales_call','https://fixture.example.test/rest/v1/rpc/claude_creator_read'].includes(url));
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
    '../../lib/member-admin-server':load('app/lib/member-admin-server.ts',{'server-only':{},'./supabase-server':helpers}),
    '../../../integrations/claude-desktop/creator-tools.mjs':{creatorTools,validateCreator},
    '../../lib/claude-meta':{},
    '../../lib/creator-templates':load('app/lib/creator-templates.ts',{}),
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
  upstreamBody={code:'42501',message:'Connection expired'};
  assert.equal((await (await POST(make(body))).json()).code,'connection_expired');
  const key='n5creator_'+'b'.repeat(43);
  const creatorRequest=(args={},tool='search_creators')=>{
    const request=make({tool,arguments:args});request.headers.set('X-N5-Creator-Key',key);return request;
  };
  process.env.CLAUDE_CREATOR_SEARCH_ENABLED='false';
  assert.equal((await POST(creatorRequest())).status,403);
  process.env.CLAUDE_CREATOR_SEARCH_ENABLED='true';
  assert.equal((await POST(make({tool:'search_creators',arguments:{}}))).status,403);
  assert.equal((await POST(creatorRequest({limit:26}))).status,400);
  process.env.CLAUDE_CREATOR_WORKFLOW_ENABLED='true';
  const batch={client_id:'20000000-0000-4000-8000-000000000001',creator_ids:['20000000-0000-4000-8000-000000000002'],template:'invitation',fields:['Venue','Experience','Thursday']};
  assert.equal((await POST(creatorRequest({...batch,fields:['venue']},'prepare_messages'))).status,400);
  status=200;upstreamBody={status:'pending founder review'};
  assert.equal((await POST(creatorRequest(batch,'prepare_messages'))).status,200);
  status=200;upstreamBody=[{first_name:'Fixture',photo_path:'profile-photos/fixture/photo.png'}];
  const result=await (await POST(creatorRequest())).json();
  assert.deepEqual(result.data,[{first_name:'Fixture',photo_url:'https://fixture.example.test/storage/v1/object/sign/creator-uploads/profile-photos/fixture/photo.png?token=fixture'}]);
  assert.equal(received.p_creator_hash,createHash('sha256').update(key).digest('hex'));
  upstreamBody=[];
  assert.equal((await (await POST(creatorRequest({creator_id:'20000000-0000-4000-8000-000000000001'},'get_creator'))).json()).data,null);
  console.log('PASS: founder key gate, Creator validation, 15-minute Storage signing and missing detail.');
} finally {
  globalThis.fetch=originalFetch;
  for(const key of ['SUPABASE_URL','SUPABASE_SECRET_KEY','CLAUDE_SALES_ENABLED','CLAUDE_CREATOR_SEARCH_ENABLED']) {
    if(env[key]===undefined)delete process.env[key];else process.env[key]=env[key];
  }
}
