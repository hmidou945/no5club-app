import {createHmac,timingSafeEqual} from "node:crypto";
import {messageJob} from "../../lib/claude-meta";
export function GET(request:Request){
  const q=new URL(request.url).searchParams;
  if(!process.env.WHATSAPP_VERIFY_TOKEN || q.get("hub.mode")!=="subscribe" || q.get("hub.verify_token")!==process.env.WHATSAPP_VERIFY_TOKEN)
    return new Response(null,{status:403});
  return new Response(q.get("hub.challenge"));
}
export async function POST(request:Request){
  const secret=process.env.META_APP_SECRET;
  if(!secret || !process.env.WHATSAPP_PHONE_ID) return new Response(null,{status:503});
  const body=await request.text();
  const actual=Buffer.from(request.headers.get("x-hub-signature-256")??"");
  const expected=Buffer.from("sha256="+createHmac("sha256",secret).update(body).digest("hex"));
  if(actual.length!==expected.length || !timingSafeEqual(actual,expected)) return new Response(null,{status:403});
  for(const entry of JSON.parse(body).entry??[]) for(const {value} of entry.changes??[]){
    if(value?.metadata?.phone_number_id!==process.env.WHATSAPP_PHONE_ID) continue;
    for(const s of value.statuses??[]) if(["sent","delivered","read","failed"].includes(s.status))
      await messageJob("event",{provider_id:s.id,status:s.status});
    for(const m of value.messages??[]) if(m.context?.id)
      await messageJob("event",{provider_id:m.context.id,status:"replied"});
  }
  return new Response("OK");
}
