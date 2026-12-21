// Draft English copy. Keep the approved Meta bodies and positional parameters in sync.
export const templates = {
  invitation: {
    fields: ["Venue", "Experience", "Proposed date and time"],
    body: "Hi from N5 CLUB! We’d like to invite you to {{1}} for {{2}} on {{3}}. Reply if you’re interested and we’ll confirm availability."
  },
  confirmation: {
    fields: ["Venue", "Confirmed date and time", "Arrival instructions"],
    body: "N5 CLUB confirms your visit to {{1}} on {{2}}. Arrival details: {{3}}. Please reply if you need to reschedule."
  },
  reminder_day_before: {
    fields: ["Venue", "Time in Dubai"],
    body: "A reminder from N5 CLUB for your visit tomorrow at {{1}} at {{2}}. Please reply if your plans have changed."
  },
  proof_24h: {
    fields: ["Venue", "Visit date", "Agreed deliverables"],
    body: "Thank you for visiting {{1}} on {{2}} with N5 CLUB. Please reply with the links or screenshots for the agreed items: {{3}}. If you already sent them, no action is needed."
  },
  overdue_48h: {
    fields: ["Venue", "Visit date", "Outstanding items"],
    body: "N5 CLUB is following up on your visit to {{1}} on {{2}}. We are still missing {{3}}. Please reply with the outstanding items or let us know if you need help."
  }
};
export function templatePreview(name:string, fields:string[]){
  if(!Object.hasOwn(templates,name)) return null;
  const entry=templates[name as keyof typeof templates];
  if(!Array.isArray(fields)||fields.length!==entry.fields.length||
    fields.some(f=>typeof f!=="string"||!f.trim()||f.length>80||/[{}\r\n\t]/.test(f))) return null;
  return entry.body.replace(/\{\{(\d+)\}\}/g,(_,n)=>fields[Number(n)-1]);
}
