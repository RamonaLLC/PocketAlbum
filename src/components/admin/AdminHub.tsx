import React,{useEffect,useState} from 'react';
import {Shield, X} from 'lucide-react';
import type {User} from '../../types';
import {safetyRequest} from '../CommunitySafety';
import {ChatModerationModal} from '../chat/ChatModerationModal';

const tabs=['Accounts','Groups','Messages','Reports','Hidden content','News review','Suggestions','Audit'] as const;
type Tab=typeof tabs[number];
const endpoints:Record<Tab,string>={Accounts:'/admin/hub/accounts',Groups:'/admin/hub/groups',Messages:'/admin/hub/messages',Reports:'/admin/community-reports','Hidden content':'/admin/community-hidden','News review':'/admin/hub/news',Suggestions:'/admin/hub/suggestions',Audit:'/admin/hub/audit'};
type Restriction={kind:string;until_at?:string;reason?:string};
type Row={original_url?:string;source_name?:string;id?:string;username?:string;name?:string;kind?:string;content_id?:string;subject_username?:string;operator_username?:string;action?:string;reason?:string;created_at?:string;hidden_at?:string;subject_kind?:string;subject_ref?:string;channel_id?:string;content?:string;image_url?:string;state?:string;is_admin?:number;is_mod?:number;restriction?:Restriction|null;members_count?:number;leader_username?:string;evidence?:Record<string,unknown>;photos?:unknown[];available?:boolean};
type Action={label:string;path:string;method?:string;action?:string;needsUntil?:boolean;needsName?:boolean;review?:boolean};
const btn='px-3 py-2 border border-rule rounded-lg font-semibold text-xs disabled:opacity-50';
const Photo:React.FC<{value:unknown}>=({value})=>{
  if(typeof value!=='string'|| !/^(https?:\/\/|data:image\/)/i.test(value))return null;
  return <img src={value} alt="Content for moderation" className="max-h-48 max-w-full rounded-lg object-contain" referrerPolicy="no-referrer"/>;
}
function Evidence({row}:{row:Row}){
  const evidence=row.evidence??{};
  let photos:unknown[]=[...(row.photos??[])];
  if(typeof evidence.photos_json==='string')try{const parsed=JSON.parse(evidence.photos_json);if(Array.isArray(parsed))photos.push(...parsed);}catch{}
  const imageKeys=['profile_photo','main_photo','icon_url'];
  return <div className="space-y-2">
    {Object.entries(evidence).filter(([key])=>!imageKeys.includes(key)&&key!=='photos_json').map(([key,value])=><p className="break-words text-sm" key={key}><strong>{key.replaceAll('_',' ')}:</strong> {String(value)}</p>)}
    <div className="flex flex-wrap gap-2">{imageKeys.map(key=><Photo key={key} value={evidence[key]}/>)}{photos.map((photo,i)=><Photo key={i} value={photo}/>)}</div>
  </div>;
}
export function AdminHub({currentUser,onClose,onFacebook,onNews}:{currentUser:User;onClose:()=>void;onFacebook:()=>void;onNews:()=>void}){
  const [tab,setTab]=useState<Tab>(currentUser.is_admin?'Accounts':'Reports'),[query,setQuery]=useState(''),[channel,setChannel]=useState('');
  const [rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState('');
  const [selected,setSelected]=useState<Action|null>(null),[reason,setReason]=useState(''),[until,setUntil]=useState(''),[username,setUsername]=useState('');
  const [chatReviews,setChatReviews]=useState(false);
  const isAdmin=!!currentUser.is_admin;
  async function load(next=tab,q=query,c=channel){
    setBusy(true);setError('');
    try{
      const suffix=['Accounts','Groups','Messages','Suggestions','News review'].includes(next)?'?'+new URLSearchParams({q,channel:c}):'';
      const data=await safetyRequest<Row[]>(endpoints[next]+suffix);
      setRows(data);
    }catch(e){setError((e as Error).message);setRows([]);}finally{setBusy(false);}
  }
  useEffect(()=>{void load(tab,'','');},[tab]);
  function select(action:Action){setSelected(action);setReason('');setUntil('');setUsername('');setError('');setResult('');}
  async function apply(){
    if(!selected||!reason.trim()||busy)return;
    if(selected.needsUntil&&(!until||!Number.isFinite(Date.parse(until))))return;
    if(!window.confirm(selected.label+'? This action will affect the live community.'))return;
    setBusy(true);setError('');
    try{
      const body=selected.review?{decision:selected.action,reason}:{action:selected.action,reason,username:username.trim(),until:until?new Date(until).toISOString():undefined};
      await safetyRequest(selected.path,selected.method||'POST',body);
      setSelected(null);setResult('Action recorded successfully.');await load();
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  function actionButton(label:string,path:string,action:string,opts:Partial<Action>={}){
    return <button type="button" key={label} className={btn+' text-pine'} disabled={busy} onClick={()=>select({label,path,action,...opts})}>{label}</button>;
  }
  function actions(row:Row){
    const id=encodeURIComponent(row.id||''),content=encodeURIComponent(row.content_id||'');
    if(tab==='Accounts'&&isAdmin){
      if(row.is_admin)return <p className="text-xs font-semibold text-pine">Protected administrator</p>;
      const path='/admin/hub/accounts/'+id;
      return <>{actionButton('Ban account',path,'ban')}{actionButton('Suspend account',path,'suspend',{needsUntil:true})}{actionButton('Force username change',path,'rename',{needsName:true})}{row.restriction&&actionButton('Restore access',path,'restore')}</>;
    }
    if(tab==='Groups'&&isAdmin){
      const path='/admin/hub/groups/'+id;
      return <>{actionButton('Temporarily lock',path,'lock',{needsUntil:true})}{actionButton('Remove group',path,'archive')}{row.restriction&&actionButton('Restore group',path,'restore')}</>;
    }
    if(tab==='Messages'&&isAdmin){
      const path='/admin/hub/messages/'+id;
      return row.state==='removed'?actionButton('Restore message',path,'restore'):actionButton('Remove message',path,'remove');
    }
    if(tab==='News review'&&isAdmin){
      const path='/admin/hub/news/'+id;
      return <>{actionButton('Approve headline/link (rights verified)',path,'publish')}{actionButton('Reject news item',path,'reject')}</>;
    }
    if(tab==='Suggestions'&&isAdmin){
      const path='/admin/hub/suggestions/'+id;
      return <>{actionButton('Mark reviewed',path,'reviewed')}{actionButton('Mark resolved',path,'resolved')}{row.state!=='submitted'&&actionButton('Reopen suggestion',path,'submitted')}</>;
    }
    if(tab==='Reports'){
      const path='/admin/community-reports/'+id+'/resolve';
      return <>{actionButton('Dismiss report',path,'dismiss',{review:true})}{actionButton('Hide reported content',path,'hide',{review:true})}</>;
    }
    if(tab==='Hidden content'){
      return actionButton('Restore content','/admin/community-hidden/'+encodeURIComponent(row.kind||'')+'/'+content,'restore',{method:'DELETE',review:true});
    }
    return null;
  }
  return <div className="fixed inset-0 z-50 bg-scrim/60 backdrop-blur-sm flex items-center justify-center p-3">
    <section role="dialog" aria-modal="true" aria-label="PocketAlbum Admin Hub" className="bg-paper border border-rule rounded-3xl max-w-3xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
      <header className="flex gap-3 items-center p-4 border-b border-rule">
        <Shield className="text-brass shrink-0"/><div className="flex-1"><h2 className="font-serif font-bold text-lg">Admin Hub</h2><p className="text-xs text-secondary">Community operations and moderation</p></div><button aria-label="Close Admin Hub" onClick={onClose}><X/></button>
      </header>
      <div className="overflow-y-auto p-4 space-y-4">
        <div className="flex flex-wrap gap-2"><button className={btn} onClick={()=>setChatReviews(true)}>Chat report queue</button>{isAdmin&&<button className={btn} onClick={()=>{onClose();onFacebook();}}>Facebook automation</button>}{isAdmin&&<button className={btn} onClick={()=>{onClose();onNews();}}>News management</button>}</div>
        <nav aria-label="Admin Hub sections" className="flex flex-wrap gap-2">{tabs.filter(t=>isAdmin||['Reports','Hidden content'].includes(t)).map(t=><button className={btn+(tab===t?' bg-pine text-sheet':' bg-sheet')} key={t} aria-pressed={tab===t} disabled={busy} onClick={()=>{setTab(t);setQuery('');setChannel('');setSelected(null);setRows([]);}}>{t}</button>)}</nav>
        {['Accounts','Groups','Messages','Suggestions','News review'].includes(tab)&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();void load();}}>
          <label className="text-sm block">Search {tab.toLowerCase()}<input className="w-full block border border-rule rounded-lg p-2" value={query} onChange={e=>setQuery(e.target.value)} /></label>
          {tab==='Messages'&&<label className="text-sm block">Channel ID (optional)<input className="w-full block border border-rule rounded-lg p-2" value={channel} onChange={e=>setChannel(e.target.value)} placeholder="universal or group:ID"/></label>}
          <button className={btn} disabled={busy}>Search</button>
        </form>}
        <button type="button" className="text-pine underline text-sm" onClick={()=>void load()} disabled={busy}>Refresh</button>
        {error&&<p role="alert" className="text-red-800 text-sm">{error}</p>}{result&&<p role="status" className="text-pine">{result}</p>}
        {selected&&<section className="bg-sheet rounded-xl border border-brass p-3 space-y-2">
          <h3 className="font-bold">{selected.label}</h3>
          {selected.needsUntil&&<label className="block text-sm">End date and time<input type="datetime-local" className="block border border-rule w-full p-2 rounded-lg" value={until} onChange={e=>setUntil(e.target.value)} /></label>}
          {selected.needsName&&<label className="block text-sm">New username<input className="block border border-rule w-full p-2 rounded-lg" maxLength={40} value={username} onChange={e=>setUsername(e.target.value)} /></label>}
          <label className="block text-sm">Reason for this action<textarea className="block border border-rule w-full p-2 rounded-lg" maxLength={500} rows={3} value={reason} onChange={e=>setReason(e.target.value)}/></label>
          <div className="flex gap-2"><button type="button" className={btn+' bg-pine text-sheet'} disabled={busy||!reason.trim()||(selected.needsName&&!username.trim())||(selected.needsUntil&&!until)} onClick={()=>void apply()}>Confirm action</button><button type="button" className={btn} onClick={()=>setSelected(null)}>Cancel</button></div>
          <p className="text-xs text-secondary">Removing a group or message hides it from the community; administrators can restore it. A ban or suspension prevents app access.</p>
        </section>}
        {busy&&<p>Loading…</p>}
        {!busy&&!rows.length&&<p className="text-secondary">No matching records.</p>}
        {rows.map((row,index)=><article key={row.id||[row.kind,row.content_id,index].join(':')} className="rounded-xl border border-rule/70 p-3 bg-sheet space-y-2 min-w-0">
          <h3 className="font-semibold break-words">{row.username||row.name||row.subject_username||row.kind||row.id}{row.kind&&' · '+row.kind}</h3>
          {row.restriction&&<p className="text-sm text-red-800">{row.restriction.kind}{row.restriction.until_at?' until '+new Date(row.restriction.until_at).toLocaleString():''} · {row.restriction.reason}</p>}
          {row.leader_username&&<p className="text-xs">Host: {row.leader_username} · {row.members_count} members</p>}
          {row.state&&<p className="text-xs text-secondary">{row.state} · {row.channel_id}</p>}
          {row.original_url&&/^https?:\/\//.test(row.original_url)&&<a className="block text-pine underline" href={row.original_url} target="_blank" rel="noreferrer">Review original source: {row.source_name||'Publisher'}</a>}
          {row.content&&<p className="break-words whitespace-pre-wrap">{row.content}</p>}<Photo value={row.image_url}/>
          {row.evidence&&<Evidence row={row}/>}
          {row.reason&&<p className="text-sm break-words">Reason: {row.reason}</p>}
          {row.created_at&&<p className="text-xs text-secondary">{new Date(row.created_at).toLocaleString()}</p>}
          {row.operator_username&&<p className="text-sm">{row.operator_username}: {row.action} ({row.subject_kind})</p>}
          <div className="flex flex-wrap gap-2">{actions(row)}</div>
        </article>)}
      </div>
    </section>
    {chatReviews&&<ChatModerationModal currentUser={currentUser} onClose={()=>setChatReviews(false)}/>}
  </div>;
}
