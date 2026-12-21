import {ApiError,apiError,json,requireOperator,sameOrigin,uuid} from "../../lib/supabase-server";
import {messageJob} from "../../lib/claude-meta";

export async function POST(request:Request){
  try{
    sameOrigin(request);
    const {user}=await requireOperator(request,true);
    const {op,batch_id}=await request.json();
    const env=process.env;
    if(op==="status"){
      const graph=/^v\d+\.\d+$/.test(env.META_GRAPH_VERSION??"");
      return json({
        "Creator search":env.CLAUDE_CREATOR_SEARCH_ENABLED==="true",
        "Briefs, visits and approvals":env.CLAUDE_CREATOR_WORKFLOW_ENABLED==="true",
        "WhatsApp webhook":Boolean(env.WHATSAPP_VERIFY_TOKEN&&env.META_APP_SECRET&&env.WHATSAPP_PHONE_ID),
        "WhatsApp delivery":Boolean(graph&&env.N5_WHATSAPP_ENABLED==="true"&&env.WHATSAPP_TOKEN&&env.WHATSAPP_PHONE_ID&&env.WHATSAPP_LANGUAGE&&env.META_APP_SECRET&&env.WHATSAPP_VERIFY_TOKEN),
        "Instagram read access":Boolean(graph&&env.N5_INSTAGRAM_ENABLED==="true"&&env.INSTAGRAM_USER_ID&&env.INSTAGRAM_TOKEN)
      });
    }
    if(env.CLAUDE_CREATOR_WORKFLOW_ENABLED!=="true") throw new ApiError(503,"Workflow disabled.");
    if(!["review","approve","reject"].includes(op)) throw new ApiError(400,"Invalid action.");
    return json(await messageJob(op,{reviewer:user.id,batch_id:op==="review"?undefined:uuid(batch_id)}));
  }catch(error){return apiError(error);}
}
