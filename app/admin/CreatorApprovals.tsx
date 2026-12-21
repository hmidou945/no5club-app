"use client";
import {useState} from "react";
type Batch={id:string;business_name:string;template:string;fields:string[];cycle_start:string;recipients:{id:string;name:string}[]|null};

export function CreatorApprovals({token}:{token:string}){
  const [rows,setRows]=useState<Batch[]>([]);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  async function review(op:string,batch_id?:string){
    setBusy(true);
    try{
      const response=await fetch("/api/creator-approvals",{method:"POST",
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({op,batch_id})});
      if(!response.ok) throw Error();
      if(op==="review"){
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
    <summary className="cursor-pointer font-semibold">WhatsApp approvals</summary>
    <button className="my-2 underline" disabled={busy} onClick={()=>review("review")}>Load pending batches</button>
    <p role="status">{notice}</p>
    {rows.map(row=><article key={row.id} className="mt-3 border-t py-3">
      <strong>{row.business_name} · {row.cycle_start} · {row.template}</strong>
      <ol>{row.fields.map((field,i)=><li key={i}>{i+1}. {field}</li>)}</ol>
      <ul>{row.recipients?.map(r=><li key={r.id}>{r.name} <small>{r.id}</small></li>)}</ul>
      <button className="mt-2 rounded bg-[#302824] px-3 py-2 text-white" disabled={busy||!row.recipients?.length}
        onClick={()=>review("approve",row.id)}>Approve list and authorize send</button>
      <button className="ml-4 underline" disabled={busy} onClick={()=>review("reject",row.id)}>Reject</button>
    </article>)}
  </details>;
}
