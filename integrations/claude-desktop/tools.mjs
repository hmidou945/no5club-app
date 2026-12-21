const string = { type: 'string', maxLength: 8000 };
const uuid = { type: 'string', format: 'uuid' };
const email = { type: 'string', format: 'email', maxLength: 254, pattern: "^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$" };
const limit = { type: 'integer', minimum: 1, maximum: 100 };
const list = {type:['string','array'],items:string,minItems:1,maxItems:100};
const edits = {status:string,priority:string,owner:string,next_follow_up_date:{type:['string','null']},
  notes:string,email,phone:string,instagram_handle:string,package_interest:string,deal_value:{type:['string','number']}};
const fields = {...edits,venue_name:string,business_name:string,category:string,area:string,location:string,
  website:string,contact_name:string,role:string,source:string};
const definitions = [
  ['search_leads','Search by venue or contact, status list, area list, owner, category, A/B/C priority or due date (Dubai).',{text:string,status:list,area:list,owner:string,category:string,priority:string,due_before:string,limit},[]],
  ['get_lead','Lead, notes, activity history and drafts.',{lead_id:uuid},['lead_id']],
  ['update_lead','Append notes and change CRM fields. Do not contact is sticky.',{lead_id:uuid,...edits,next_date:edits.next_follow_up_date,next_step:string,lost_reason:string},['lead_id']],
  ['add_lead','Create a lead with venue_name. Check duplicates first.',fields,[]],
  ['add_leads_bulk','Up to 100 leads with venue_name. Returns one outcome per input in order.',{leads:{type:'array',minItems:1,maxItems:100,items:{type:'object',properties:fields,additionalProperties:false}}},['leads']],
  ['list_changes','Changes since ISO timestamp and outstanding follow-ups. Use next_offset for subsequent pages.',{since:string,owner:string,offset:{type:'integer',minimum:0,maximum:10000000}},['since']],
  ['log_activity','Record a reported activity. by must match the connected team member.',{lead_id:uuid,type:{type:'string',enum:['call','email','DM','WhatsApp','meeting','proposal sent','note']},date:string,text:string,notes:string,by:string},['lead_id']],
  ['create_draft', 'Save a draft for manual review. For email, supply to_email as the recipient.', {lead_id:uuid,channel:{type:'string',enum:['email','whatsapp','instagram']},subject:string,body:string,to_email:email}, ['lead_id','channel','body']],
  ['update_draft', 'Update a draft belonging to this connection, including its Hostinger copy when applicable.', {draft_id:uuid,subject:string,body:string,to_email:email}, ['draft_id']],
  ['delete_draft', 'Remove a draft belonging to this connection, including its Hostinger copy when applicable.', {draft_id:uuid}, ['draft_id']],
  ['sync_draft', 'Check Sent for a manually sent draft and refresh its CRM status. Preserve the N5 reference in the email.', {draft_id:uuid}, ['draft_id']],
  ['list_drafts', 'List up to 100 drafts for permitted leads. No approval or send operation.', {lead_id:uuid,limit}, []],
  ['pipeline_summary', 'Counts by status, category and owner plus Dubai follow-ups.', {}, []],
];
export const tools = definitions.map(([name,description,properties,required]) => ({
  name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},
  annotations:{readOnlyHint:['list_changes','search_leads','get_lead','list_drafts','pipeline_summary'].includes(name),destructiveHint:name==='delete_draft',openWorldHint:false},
}));

export function validate(name, args) {
  const tool = tools.find(t => t.name === name);
  if (!tool || !args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Invalid tool or arguments.');
  if (tool.inputSchema.required.some(key => !(key in args))) throw new Error('Required field missing.');
  for (const [key,value] of Object.entries(args)) {
    const schema = tool.inputSchema.properties[key];
    if (!Object.hasOwn(tool.inputSchema.properties,key)) throw Error('Forbidden field.');
    if(Array.isArray(value) && schema.items){
      if(!value.length || value.length>schema.maxItems || key!=='leads' && value.some(v=>typeof v!=='string')) throw Error('Invalid list.');
      continue;
    }
    const type = value === null ? 'null' : typeof value;
    if (!schema || !(Array.isArray(schema.type) ? schema.type.includes(type) : schema.type === type || schema.type === 'integer' && Number.isInteger(value)))
      throw new Error('Forbidden field or invalid type.');
    if (typeof value === 'string' && (value.length > (schema.maxLength || 8000) || schema.format === 'uuid' && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)))
      throw new Error('Invalid field.');
    if (schema.enum && !schema.enum.includes(value) || schema.type === 'integer' && (value < schema.minimum || value > schema.maximum)) throw new Error('Invalid value.');
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) throw new Error('Invalid field.');
  }
  if (Buffer.byteLength(JSON.stringify(args)) > (name==='add_leads_bulk'?500000:24000)) throw new Error('Arguments too large.');
  if (name === 'create_draft' && (args.channel === 'email') !== ('to_email' in args)) throw new Error('Supply a recipient for email drafts only.');
  return tool;
}
