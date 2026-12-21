import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {createHmac,timingSafeEqual} from "node:crypto";
import ts from "typescript";
const env={N5_INSTAGRAM_ENABLED:"true",INSTAGRAM_USER_ID:"1",INSTAGRAM_TOKEN:"fixture",
  META_GRAPH_VERSION:"v25.0",WHATSAPP_VERIFY_TOKEN:"synthetic",WHATSAPP_LANGUAGE:"en",WHATSAPP_TOKEN:"fixture",WHATSAPP_PHONE_ID:"2",META_APP_SECRET:"test"};
const calls=[];
const database=async(path,{body})=>{
  const {op,args}=JSON.parse(body);
  calls.push({op,args});
  if(op==="claim") return [{id:"synthetic",phone:"+971 000000000",template:"invitation",fields:["Dubai","Spa","Thursday at 3 PM"]}];
  return true;
};
let sends=0;
async function fetch(url,options){
  if(url.endsWith("/2/messages")){
    sends++;
    const data=JSON.parse(options.body);
    assert.equal(data.template.name,"invitation");
    assert.equal(data.to,"971000000000");
    return Response.json({messages:[{id:"fake"}]});
  }
  assert.equal(options.method,"GET");
  if(url.includes("/conversations"))return Response.json({data:[{messages:{data:[
    {from:{id:"1",username:"n.5club"},message:"outbound"},
    {from:{id:"3",username:"other"},message:"hi private@example.test +971000000000"}]}}]});
  if(url.includes("/media?"))return Response.json({data:[{id:"p",timestamp:new Date().toISOString(),permalink:"fixture"}]});
  if(url.includes("/insights?"))return Response.json({data:[{name:"reach",total_value:{value:12}},{name:"views",values:[{value:20}]}]});
  return Response.json({username:"n.5club",followers_count:15});
}
function load(path,extra={}){
  const source=ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  runInNewContext(source,{exports,process:{env},fetch,Buffer,Response,URL,AbortSignal,
    require:name=>({"./supabase-server":{ApiError:Error,database},"node:crypto":{createHmac,timingSafeEqual},...extra})[name]});
  return exports;
}
const preview=load("app/lib/creator-templates.ts");
for(const [name,template] of Object.entries(preview.templates)){
  assert.equal(preview.templatePreview(name,[]),null);
  assert(!preview.templatePreview(name,template.fields).includes("{{"));
}
const meta=load("app/lib/claude-meta.ts",{"./creator-templates":preview});
await assert.rejects(meta.dispatch("batch"));
assert.equal(sends,0);
env.N5_WHATSAPP_ENABLED="true";
await meta.dispatch("batch");
assert.equal(sends,1);
assert.equal(calls.at(-1).args.status,"accepted");
const hooks=load("app/api/whatsapp-events/route.ts",{"../../lib/claude-meta":meta});
assert.equal(await (hooks.GET(new Request("https://example.test?hub.mode=subscribe&hub.verify_token=synthetic&hub.challenge=123"))).text(),"123");
assert.equal(hooks.GET(new Request("https://example.test?hub.mode=subscribe&hub.verify_token=wrong")).status,403);
const body=JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:"2"},statuses:[{id:"fake",status:"read"}]}}]}]});
const post=signature=>hooks.POST(new Request("https://example.test",{method:"POST",body,headers:{"x-hub-signature-256":signature}}));
assert.equal((await post("incorrect")).status,403);
assert.equal((await post("sha256="+createHmac("sha256","test").update(body).digest("hex"))).status,200);
assert.equal(calls.at(-1).args.status,"read");
const inbox=await meta.instagram("instagram_inbox");
assert.equal(inbox.length,1);
assert(!JSON.stringify(inbox).includes("971"));
assert(!JSON.stringify(inbox).includes("example.test"));
const insights=await meta.instagram("instagram_insights");
assert.equal(insights.until-insights.since,30*86400);
assert.equal(insights.top_posts[0].metrics.views,20);
console.log("PASS: synthetic WhatsApp template, disabled gate, webhook signature, Instagram inbound only, redaction and 30-day insights.");
