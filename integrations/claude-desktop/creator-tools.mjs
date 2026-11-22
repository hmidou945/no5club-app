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
export const creatorTools = [
  ['search_creators','Founder-only creator shortlist. Use country names, not ethnicity. Filters combine with AND; within each list any value matches. Both requires both selections. Follower ranges must fit requested bounds. Age upper bound is exclusive. Views are average reel views.',filters,[]],
  ['get_creator','Read one eligible creator and available collaboration history. Null means not tracked.',{creator_id:uuid},['creator_id']]
].map(([name,description,properties,required])=>({name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}}));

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
  return tool;
}
