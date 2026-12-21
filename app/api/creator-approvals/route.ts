import {ApiError,apiError,json,requireOperator,sameOrigin,uuid} from "../../lib/supabase-server";
import {messageJob} from "../../lib/claude-meta";

export async function POST(request:Request){
  try{
    sameOrigin(request);
    const {user}=await requireOperator(request,true);
    if(process.env.CLAUDE_CREATOR_WORKFLOW_ENABLED!=="true") throw new ApiError(503,"Workflow disabled.");
    const {op,batch_id}=await request.json();
    if(!["review","approve","reject"].includes(op)) throw new ApiError(400,"Invalid action.");
    return json(await messageJob(op,{reviewer:user.id,batch_id:op==="review"?undefined:uuid(batch_id)}));
  }catch(error){return apiError(error);}
}
