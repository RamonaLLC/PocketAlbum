import React,{useEffect,useState} from 'react';

export function PrivacyNotice(){
  const [notice,setNotice]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let alive=true;
    fetch('/api/privacy-notice',{cache:'no-store'}).then(async response=>{
      if(!response.ok)return;
      const value=await response.json();
      if(alive&&typeof value.text==='string')setNotice(value.text);
    }).catch(()=>{}).finally(()=>{if(alive)setLoading(false)});
    return ()=>{alive=false};
  },[]);
  return <main className="min-h-screen bg-sheet p-5">
    <article className="bg-paper border border-rule rounded-2xl max-w-2xl mx-auto p-6 space-y-4">
      <h1 className="font-serif text-3xl font-bold text-ink">PocketAlbum Privacy Notice</h1>
      {loading?<p>Loading privacy notice…</p>:notice?<div className="text-sm leading-relaxed whitespace-pre-wrap break-words">{notice}</div>:<p role="status">The final privacy notice has not been published. PocketAlbum is in pre-release preparation.</p>}
      <a className="block text-pine underline" href="/account-deletion">Account and data deletion</a>
      <a className="block text-pine underline" href="/child-safety">Child safety standards</a>
      <a className="block text-pine underline" href="/community-rules">Community rules</a>
      <a className="block text-pine underline" href="/">Back to PocketAlbum</a>
    </article>
  </main>;
}
