import React,{useEffect,useState} from 'react';
import { Flag, Ban } from 'lucide-react';

type Kind='profile'|'coin'|'bullion'|'colonial'|'group';
let configPromise:Promise<boolean>|undefined;
function useRealAccount(){
  const [real,setReal]=useState(false);
  useEffect(()=>{
    let alive=true;
    configPromise??=fetch('/api/auth/config',{cache:'no-store'}).then(r=>r.ok?r.json():{}).then((c:any)=>c.mode==='firebase').catch(()=>false);
    void configPromise.then(value=>{if(alive)setReal(value)});
    return ()=>{alive=false};
  },[]);
  return real;
}
export async function safetyRequest<T=any>(path:string,method='GET',body?:unknown):Promise<T>{
  const res=await fetch('/api'+path,{method,cache:'no-store',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  const data=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error||'Request failed. Try again.');
  return data as T;
}

export function ReportContent({kind,id,label}:{kind:Kind;id:string;label?:string}){
  const real=useRealAccount();
  const [open,setOpen]=useState(false),[category,setCategory]=useState('Objectionable content'),[reason,setReason]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
  if(!real) return null;
  const submit=async ()=>{
    setBusy(true);setStatus('');
    try{await safetyRequest('/community/reports','POST',{kind,content_id:id,reason:(category+(reason.trim()?': '+reason.trim():'' )).slice(0,500)});setStatus('Report sent to moderators.');setReason('');setOpen(false);}
    catch(error){setStatus((error as Error).message);}finally{setBusy(false);}
  };
  return <div className="text-xs min-w-0">
    <button type="button" className="inline-flex items-center gap-1 underline text-red-800 font-semibold" onClick={()=>setOpen(v=>!v)} aria-expanded={open}><Flag size={13}/>{label||'Report content'}</button>
    {open&&<div className="rounded-lg border border-rule p-3 my-2 space-y-2 bg-paper">
      <label className="block font-semibold">Reason<select className="block w-full border border-rule rounded-lg p-2 mt-1" value={category} onChange={e=>setCategory(e.target.value)}><option>Objectionable content</option><option>Harassment or threats</option><option>Child safety concern</option><option>Fraud or spam</option><option>Privacy or rights concern</option><option>Other concern</option></select></label>
      <label className="block font-semibold">Additional details (optional; do not upload or copy harmful material)
        <textarea className="block w-full border border-rule rounded-lg p-2 mt-1 text-base" maxLength={500} rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Describe the problem"/>
      </label>
      <button type="button" disabled={busy||!category} onClick={()=>void submit()} className="px-3 py-2 rounded-lg bg-pine text-sheet disabled:opacity-50">Submit report</button>
      <button type="button" onClick={()=>setOpen(false)} className="ml-3 underline">Cancel</button>
    </div>}
    {status&&<p role="status" className="mt-1">{status}</p>}
  </div>;
}
export function BlockCollector({id,username,onBlocked}:{id:string;username:string;onBlocked?:()=>void}){
  const real=useRealAccount();
  const [status,setStatus]=useState(''),[busy,setBusy]=useState(false);
  if(!real) return null;
  async function block(){
    if(!window.confirm('Block '+username+'? You will no longer see each other’s profiles or messages or be able to contact each other. You can unblock this collector in Settings.')) return;
    setBusy(true);setStatus('');
    try{await safetyRequest('/community/blocks/'+encodeURIComponent(id),'POST');if(onBlocked)onBlocked();else window.location.reload();}
    catch(error){setStatus((error as Error).message);}finally{setBusy(false);}
  }
  return <span className="text-xs"><button type="button" disabled={busy} onClick={()=>void block()} className="inline-flex gap-1 items-center text-red-800 underline font-semibold"><Ban size={13}/>Block collector</button>{status&&<span role="alert" className="block">{status}</span>}</span>;
}
export function BlockedCollectors(){
  const [rows,setRows]=useState<{id:string;username:string}[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
  async function load(){
    setBusy(true);setStatus('');
    try{setRows(await safetyRequest('/community/blocks'));}catch(error){setStatus((error as Error).message);}finally{setBusy(false);}
  }
  async function unblock(id:string){
    if(!window.confirm('Unblock this collector?'))return;
    setBusy(true);setStatus('');
    try{await safetyRequest('/community/blocks/'+encodeURIComponent(id),'DELETE');await load();}catch(error){setStatus((error as Error).message);}finally{setBusy(false);}
  }
  return <details className="mt-3" onToggle={e=>{if(e.currentTarget.open)void load();}}>
    <summary className="cursor-pointer font-semibold text-pine">Blocked collectors</summary>
    {busy&&<p>Loading…</p>}{status&&<p role="alert">{status}</p>}
    {!busy&&!rows.length&&!status&&<p className="mt-2">No blocked collectors.</p>}
    {rows.map(row=><div className="flex items-center justify-between gap-3 py-2" key={row.id}><span>{row.username}</span><button type="button" className="underline text-pine" disabled={busy} onClick={()=>void unblock(row.id)}>Unblock</button></div>)}
  </details>;
}
