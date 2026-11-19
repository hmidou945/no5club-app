const string = { type: 'string', maxLength: 8000 };
const uuid = { type: 'string', format: 'uuid' };
const email = { type: 'string', format: 'email', maxLength: 254, pattern: "^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$" };
const limit = { type: 'integer', minimum: 1, maximum: 100 };
const definitions = [
  ['search_leads', 'Search permitted business leads (at most 100).', {text:string,status:string,category:string,priority:string,due_before:string,limit}, []],
  ['get_lead', 'Read a permitted business lead, last 100 activities and drafts.', {lead_id:uuid}, ['lead_id']],
  ['update_lead', 'Update the email address or follow-up fields of a permitted lead. Notes are appended.', {lead_id:uuid,status:string,priority:string,next_date:{type:['string','null']},next_step:string,lost_reason:string,notes:string,email}, ['lead_id']],
  ['add_lead', 'Create an assigned business lead in New status, pending human verification. Duplicate names/phones are refused.', {business_name:string,category:string,location:string,website:string,email:string,phone:string,contact_name:string}, ['business_name']],
  ['log_activity', 'Append a note attributed to the human using Claude. Cannot claim a message was sent.', {lead_id:uuid,notes:string}, ['lead_id','notes']],
  ['create_draft', 'Save a draft for manual review. For email, supply to_email as the recipient.', {lead_id:uuid,channel:{type:'string',enum:['email','whatsapp','instagram']},subject:string,body:string,to_email:email}, ['lead_id','channel','body']],
  ['update_draft', 'Update a draft belonging to this connection, including its Hostinger copy when applicable.', {draft_id:uuid,subject:string,body:string,to_email:email}, ['draft_id']],
  ['delete_draft', 'Remove a draft belonging to this connection, including its Hostinger copy when applicable.', {draft_id:uuid}, ['draft_id']],
  ['sync_draft', 'Check Sent for a manually sent draft and refresh its CRM status. Preserve the N5 reference in the email.', {draft_id:uuid}, ['draft_id']],
  ['list_drafts', 'List up to 100 drafts for permitted leads. No approval or send operation.', {lead_id:uuid,limit}, []],
  ['pipeline_summary', 'Aggregate permitted leads by status.', {}, []],
];
export const tools = definitions.map(([name,description,properties,required]) => ({
  name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},
  annotations:{readOnlyHint:['search_leads','get_lead','list_drafts','pipeline_summary'].includes(name),destructiveHint:name==='delete_draft',openWorldHint:false},
}));

export function validate(name, args) {
  const tool = tools.find(t => t.name === name);
  if (!tool || !args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Invalid tool or arguments.');
  if (tool.inputSchema.required.some(key => !(key in args))) throw new Error('Required field missing.');
  for (const [key,value] of Object.entries(args)) {
    const schema = tool.inputSchema.properties[key];
    const type = value === null ? 'null' : typeof value;
    if (!schema || !(Array.isArray(schema.type) ? schema.type.includes(type) : schema.type === type || schema.type === 'integer' && Number.isInteger(value)))
      throw new Error('Forbidden field or invalid type.');
    if (typeof value === 'string' && (value.length > (schema.maxLength || 8000) || schema.format === 'uuid' && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)))
      throw new Error('Invalid field.');
    if (schema.enum && !schema.enum.includes(value) || schema.type === 'integer' && (value < schema.minimum || value > schema.maximum)) throw new Error('Invalid value.');
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) throw new Error('Invalid field.');
  }
  if (Buffer.byteLength(JSON.stringify(args)) > 24000) throw new Error('Arguments too large.');
  if (name === 'create_draft' && (args.channel === 'email') !== ('to_email' in args)) throw new Error('Supply a recipient for email drafts only.');
  return tool;
}
