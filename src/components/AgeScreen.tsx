import React,{useState} from 'react';
import {ShieldCheck} from 'lucide-react';

export function AgeScreen({onEligible,onLogout}:{onEligible:()=>Promise<void>|void;onLogout?:()=>Promise<void>}){
  const [birthDate,setBirthDate]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[denied,setDenied]=useState(false);
  async function submit(e:React.FormEvent){
    e.preventDefault();if(busy)return;
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/auth/age-check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({birthDate})});
      setBirthDate('');
      if(response.status===403){setDenied(true);setError('PocketAlbum is not available to people under 18.');return;}
      if(!response.ok){setError('Enter a valid date of birth.');return;}
      await onEligible();
    }catch{setError('Could not check eligibility. Please try again.');}finally{setBusy(false);}
  }
  return <main className="min-h-screen bg-sheet flex items-center justify-center p-5">
    <section className="bg-paper border border-rule rounded-3xl max-w-md w-full p-7 shadow-xl">
      <ShieldCheck className="w-10 h-10 mx-auto text-pine" aria-hidden="true"/>
      <h1 className="text-center text-2xl font-serif font-bold mt-3">Confirm your eligibility</h1>
      <p className="text-center text-sm text-secondary my-3">Enter your birth date. We record whether you are eligible, not your birth date.</p>
      {!denied&&<form className="space-y-3" onSubmit={submit}>
        <label className="block text-sm">Birth date<input type="date" className="block w-full border border-rule rounded-xl p-3 mt-1" min="1900-01-01" max={new Date().toISOString().slice(0,10)} required value={birthDate} onChange={e=>setBirthDate(e.target.value)} /></label>
        <button type="submit" className="w-full bg-pine text-white font-semibold rounded-xl p-3 disabled:opacity-50" disabled={!birthDate||busy}>{busy?'Checking…':'Continue'}</button>
      </form>}
      {error&&<p role="alert" className="text-red-800 text-sm mt-3">{error}</p>}
      {onLogout&&<button className="block underline text-pine mt-3" onClick={()=>void onLogout()}>Sign out</button>}
      <a href="/privacy" className="block mt-3 underline text-sm">Privacy notice</a>
      <a href="/account-deletion" className="block mt-2 underline text-sm">Request account deletion</a>
    </section>
  </main>;
}
