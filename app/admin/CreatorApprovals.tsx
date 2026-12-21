"use client";
import {templatePreview} from "../lib/creator-templates";
import {useState} from "react";
type Batch={id:string;business_name:string;template:string;fields:string[];cycle_start:string;recipients:{id:string;name:string}[]|null};

export function CreatorApprovals({token}:{token:string}){
  const [rows,setRows]=useState<Batch[]>([]);
  const [notice,setNotice]=useState("");
  const [setup,setSetup]=useState<Record<string,boolean>>({});
  const [busy,setBusy]=useState(false);
  async function review(op:string,batch_id?:string){
    setBusy(true);
    try{
      const response=await fetch("/api/creator-approvals",{method:"POST",
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({op,batch_id})});
      if(!response.ok) throw Error();
      if(op==="status"){
        setSetup(await response.json());
        setNotice("Configuration only. This check does not send messages or verify Meta credentials.");
      }else if(op==="review"){
        const data=await response.json();
        setRows(data);
        setNotice(data.length?"Check the recipient list and template fields before authorizing delivery.":"No pending batches.");
      }else{
        setRows(previous=>previous.filter(row=>row.id!==batch_id));
        setNotice(op==="approve"?"Approved for 24 hours. No messages sent yet.":"Rejected.");
      }
    }catch{setNotice("Review unavailable. Check your access and workflow settings.");}
    finally{setBusy(false);}
  }
  return <details className="my-2 rounded-lg border border-[#dedbd8] bg-white p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Creator connections and WhatsApp approvals</summary>
    <button className="my-2 mr-5 underline" disabled={busy} onClick={()=>review("status")}>Check configuration</button>
    {Object.keys(setup).length>0 && <ul className="grid gap-1 py-2">{Object.entries(setup).map(([name,ok])=>
      <li key={name}>{name} · <strong>{ok?"Enabled":"Off or incomplete"}</strong></li>)}</ul>}
    <button className="my-2 underline" disabled={busy} onClick={()=>review("review")}>Load pending batches</button>
    <p role="status">{notice}</p>
    {rows.map(row=><article key={row.id} className="mt-3 border-t py-3">
      <strong>{row.business_name} · {row.cycle_start} · {row.template}</strong>
      <p className="my-2 rounded bg-[#f7f5f2] p-3">{templatePreview(row.template,row.fields)??"Invalid template parameters. Reject and prepare again."}</p>
      <ol>{row.fields.map((field,i)=><li key={i}>{i+1}. {field}</li>)}</ol>
      <ul>{row.recipients?.map(r=><li key={r.id}>{r.name} <small>{r.id}</small></li>)}</ul>
      <button className="mt-2 rounded bg-[#302824] px-3 py-2 text-white" disabled={busy||!row.recipients?.length||!templatePreview(row.template,row.fields)}
        onClick={()=>review("approve",row.id)}>Approve list and authorize send</button>
      <button className="ml-4 underline" disabled={busy} onClick={()=>review("reject",row.id)}>Reject</button>
    </article>)}
  </details>;
}
