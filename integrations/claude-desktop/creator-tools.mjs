const uuid = {type:'string',format:'uuid'};
const words = {type:'array', maxItems:50, items:{type:'string',minLength:1,maxLength:80}};
const count = {type:'integer',minimum:0,maximum:1e12};
const filters = {
  type:{type:'string',enum:['influencer','model','both']},
  nationality:words, categories:words, area:words, languages:words,
  followers_min:count, followers_max:count, avg_views_min:count,
  collaboration_type:{type:'string',enum:['gifting','paid','both']},
  permit_valid:{type:'boolean'}, age_range:{type:'string',pattern:'^[0-9]{2}-[0-9]{2,3}$'},
  exclude_ids:{type:'array',maxItems:100,items:uuid},limit:{type:'integer',minimum:1,maximum:25}
};
const text={type:'string',maxLength:1000};
const flag={type:'boolean'};
const client={client_id:uuid};
const batch={batch_id:uuid};
const date={type:'string',pattern:'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'};
const visit={...client,cycle_start:date,creator_id:uuid};
const brief={...filters,cycle_start:date,influencers:count,models:count,deliverables:words,google_review:flag,
  experiences:words,availability:words,rules:words};
const writes=['update_client_brief','update_visit','prepare_messages','send_approved_messages'];
export const creatorTools = [
  ['get_client_brief','Current brief by Sales lead ID.',client,['client_id']],
  ['update_client_brief','Merge client requirements. Use nationality and categories lists. Supply cycle_start for a new brief.',{...client,...brief},['client_id']],
  ['match_creators','Rank candidates for this cycle. Additional filters must not weaken brief requirements.',{...client,...filters,number_needed:{type:'integer',minimum:1,maximum:25}},['client_id','number_needed']],
  ['list_visits','Visits for a client, optionally by creator and cycle.',visit,['client_id']],
  ['update_visit','Record visit and proof. Include ISO time and status on creation.',{...visit,visit_at:text,status:{type:'string',enum:['invited','confirmed','visited','posted','proof missing','cancelled','no-show']},content_received:flag,google_review_received:flag,reach:count,views:count,notes:text,late_cancellation:flag},Object.keys(visit)],
  ['prepare_messages','Queue a list for founder review. No sending. Required fields in order. invitation = venue, experience, proposed date and time. confirmation = venue, date and time, arrival instructions. reminder_day_before = venue, Dubai time. proof_24h or overdue_48h = venue, visit date, agreed or outstanding items. Never include contact details.',{...client,creator_ids:{type:'array',items:uuid,maxItems:25},template:{type:'string',enum:['invitation','confirmation','reminder_day_before','proof_24h','overdue_48h']},fields:words},['client_id','creator_ids','template','fields']],
  ['send_approved_messages','Dispatch the exact approved batch once. Requires explicit human request.',batch,['batch_id']],
  ['message_status','Delivery and reply status by creator.',batch,['batch_id']],
  ['instagram_insights','Read 30-day reach, views, follower count and top posts.',{},[]],
  ['instagram_inbox','Read incoming Instagram DMs for drafting only. No sending.',{},[]],
  ['search_creators','Founder-only creator shortlist. Use country names, not ethnicity. Filters combine with AND; within each list any value matches. Both requires both selections. Follower ranges must fit requested bounds. Age upper bound is exclusive. Views are average reel views.',filters,[]],
  ['get_creator','Read one eligible creator and available collaboration history. Null means not tracked.',{creator_id:uuid},['creator_id']]
].map(([name,description,properties,required])=>({name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint:!writes.includes(name),destructiveHint:false,openWorldHint:false}}));

function valid(schema,value){
  if(schema.type==='array') return Array.isArray(value) && value.length>0 && value.length<=schema.maxItems && value.every(v=>valid(schema.items,v));
  if(schema.type==='integer') return Number.isSafeInteger(value) && value>=schema.minimum && value<=schema.maximum;
  if(typeof value!==schema.type) return false;
  if(schema.enum) return schema.enum.includes(value);
  if(schema.format==='uuid') return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
  if(schema.pattern) return new RegExp(schema.pattern).test(value);
  return schema.type!=='string' || (value.trim().length>0 && value.length<=schema.maxLength);
}

export function validateCreator(name,args){
  const tool=creatorTools.find(t=>t.name===name);
  if(!tool || !args || typeof args!=='object' || Array.isArray(args) ||
    tool.inputSchema.required.some(k=>!Object.hasOwn(args,k)) ||
    Object.entries(args).some(([k,v])=>!Object.hasOwn(tool.inputSchema.properties,k) || !valid(tool.inputSchema.properties[k],v)))
    throw Error('Invalid Creator filters.');
  if(args.followers_min>args.followers_max) throw Error('Invalid follower range.');
  if(args.age_range){
    const [lo,hi]=args.age_range.split('-').map(Number);
    if(lo<18 || hi<=lo || hi>120) throw Error('Invalid age range.');
  }
  if(!['get_creator','search_creators'].includes(name)){
    const values=Object.entries(args).filter(([k])=>!['client_id','creator_id','creator_ids','batch_id','exclude_ids','cycle_start','visit_at'].includes(k)).flatMap(([,v])=>Array.isArray(v)?v:[v]);
    if(values.some(v=>typeof v==='string' && /@|(?:\d[ .()+-]*){7}|\d{2}[\/.-]\d{2}[\/.-]\d{2}/.test(v))) throw Error('Remove contact details and personal dates.');
    if(name==="prepare_messages" && args.fields.length!==(args.template==="reminder_day_before"?2:3)) throw Error("Wrong template field count.");
    if(args.creator_ids && new Set(args.creator_ids).size!==args.creator_ids.length) throw Error('Duplicate recipient.');
  }
  return tool;
}
