import "server-only";
import {templatePreview} from "./creator-templates";
import {ApiError, database} from "./supabase-server";

function config(name:string){
  const value=process.env[name];
  if(!value) throw new ApiError(503,"Meta integration is not configured.");
  return value;
}
function graph(host:string,path:string,token:string,body?:object){
  const version=config("META_GRAPH_VERSION");
  if(!/^v\d+\.\d+$/.test(version)) throw new ApiError(503,"Invalid Meta version.");
  return fetch("https://graph."+host+".com/"+version+"/"+path,{
    method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)
  });
}
export function messageJob<T>(op:string,args:object){
  return database<T>("rpc/n5_message_job",{method:"POST",body:JSON.stringify({op,args})});
}
type Job={id:string;phone:string;template:string;fields:string[]};
export async function dispatch(batch_id:string){
  if(process.env.N5_WHATSAPP_ENABLED!=="true") throw new ApiError(503,"WhatsApp is disabled.");
  const token=config("WHATSAPP_TOKEN"), sender=config("WHATSAPP_PHONE_ID"), language=config("WHATSAPP_LANGUAGE");
  if(!/^v\d+\.\d+$/.test(config("META_GRAPH_VERSION"))||!/^\d+$/.test(sender)) throw new ApiError(503,"Check WhatsApp settings.");
  config("META_APP_SECRET");
  config("WHATSAPP_VERIFY_TOKEN");
  const jobs=await messageJob<Job[]>("claim",{batch_id});
  await Promise.all(jobs.map(async job=>{
    if(!templatePreview(job.template,job.fields)){
      await messageJob("finish",{id:job.id,status:"failed"});
      return;
    }
    let status="unknown",provider_id:string|undefined;
    try {
      const response=await graph("facebook",sender+"/messages",token,{
        messaging_product:"whatsapp",to:job.phone.replace(/\D/g,""),type:"template",
        template:{name:job.template,language:{code:language},components:job.fields.length?
          [{type:"body",parameters:job.fields.map(text=>({type:"text",text}))}]:[]}
      });
      if(response.ok){
        provider_id=(await response.json()).messages?.[0]?.id;
        if(provider_id) status="accepted";
      } else if(response.status<500) status="failed";
    } catch { /* No automatic retry after uncertain provider acceptance. */ }
    await messageJob("finish",{id:job.id,status,provider_id});
  }));
}
const redact=(s:string)=>String(s).replace(/\S+@\S+|(?:\+?\d[\s()+.-]*){7,}|\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/g,"[redacted]");
type Media={id:string;timestamp:string;permalink:string};
type DM={from:{id:string;username:string};message:string;created_time:string};
export async function instagram(tool:string){
  if(process.env.N5_INSTAGRAM_ENABLED!=="true") throw new ApiError(503,"Instagram is disabled.");
  const id=config("INSTAGRAM_USER_ID"), token=config("INSTAGRAM_TOKEN");
  async function get(path:string){
    const r=await graph("instagram",path,token);
    if(!r.ok) throw new ApiError(503,"Instagram request unavailable.");
    return r.json();
  }
  const account=await get(id+"?fields=username,followers_count");
  if(account.username!=="n.5club") throw new ApiError(403,"Unexpected Instagram account.");
  if(tool==="instagram_inbox"){
    const threads=await get(id+"/conversations?platform=instagram&fields=messages.limit(10){from,message,created_time}&limit=20");
    return threads.data.flatMap((t:{messages?:{data:DM[]}})=>(t.messages?.data??[])
      .filter(m=>m.from?.id && m.from.id!==id && m.from.username!=="n.5club" && m.message)
      .map(m=>({from:redact(m.from.username),text:redact(m.message),time:m.created_time})));
  }
  const until=Math.floor(Date.now()/1000),since=until-30*86400;
  const [stats,media]=await Promise.all([
    get(id+"/insights?metric=reach,views&period=day&metric_type=total_value&since="+since+"&until="+until),
    get(id+"/media?fields=id,timestamp,permalink&limit=50&since="+since)
  ]);
  const totals=(data:{name:string;total_value?:{value:number};values?:{value:number}[]}[])=>
    Object.fromEntries(data.filter(v=>["reach","views"].includes(v.name)).map(v=>[v.name,v.total_value?.value??v.values?.[0]?.value]));
  const posts=await Promise.allSettled((media.data as Media[]).filter(m=>Date.parse(m.timestamp)>=since*1000)
    .map(async m=>({url:m.permalink,metrics:totals((await get(encodeURIComponent(m.id)+"/insights?metric=reach,views")).data)})));
  return {since,until,followers:account.followers_count,...totals(stats.data),
    unavailable_posts:posts.filter(p=>p.status==="rejected").length,
    top_posts:posts.flatMap(p=>p.status==="fulfilled"?[p.value]:[]).sort((a,b)=>(b.metrics.views??0)-(a.metrics.views??0)).slice(0,5)};
}
