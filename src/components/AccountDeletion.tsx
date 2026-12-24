import React,{useEffect,useState} from 'react';
import {initializeApp,getApps,type FirebaseOptions} from 'firebase/app';
import {getAuth,setPersistence,inMemoryPersistence,GoogleAuthProvider,signInWithEmailAndPassword,signInWithPopup,signOut,type User as FirebaseUser} from 'firebase/auth';
import {Coins} from 'lucide-react';

export function AccountDeletion() {
  const [auth,setAuth]=useState<ReturnType<typeof getAuth>|null>(null);
  const [enabled,setEnabled]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [identity,setIdentity]=useState<FirebaseUser|null>(null);
  const [confirm,setConfirm]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [submitted,setSubmitted]=useState(false);
  useEffect(()=>{
    let alive=true;
    (async()=>{
      try{
        const response=await fetch('/api/auth/config',{cache:'no-store'});
        if(!response.ok)throw Error();
        const config=await response.json();
        if(config.mode==='firebase'&&config.deletionEnabled){
          const app=getApps().find(a=>a.name==='pocketalbum')??initializeApp(config.firebase as FirebaseOptions,'pocketalbum');
          const instance=getAuth(app);
          await setPersistence(instance,inMemoryPersistence);
          if(alive){setAuth(instance);setEnabled(true)}
        }
      }catch{if(alive)setError('Account deletion is currently unavailable. Contact PocketAlbum support.')}
      finally{if(alive)setLoaded(true)}
    })();
    return ()=>{alive=false};
  },[]);
  async function authenticate(google=false){
    if(!auth||busy)return;
    setBusy(true);setError('');
    try{
      const result=google?await signInWithPopup(auth,new GoogleAuthProvider()):await signInWithEmailAndPassword(auth,email.trim(),password);
      if(!result.user.emailVerified){
        await signOut(auth);setError('Verify your email, then try again.');return;
      }
      setIdentity(result.user);setPassword('');
    }catch{setError('Could not verify your account. Check your sign-in details and try again.')}
    finally{setBusy(false)}
  }
  async function requestDeletion(){
    if(!auth||!identity||confirm!=='DELETE'||busy)return;
    setBusy(true);setError('');
    try{
      const result=await fetch('/api/auth/account-deletion',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({idToken:await identity.getIdToken(true),confirmation:confirm})});
      if(result.status!==202)throw Error();
      setSubmitted(true);setIdentity(null);setConfirm('');
      await signOut(auth).catch(()=>{});
    }catch{setError('Could not confirm your request. Sign in again or contact support.')}
    finally{setBusy(false)}
  }
  return <main className="min-h-screen bg-sheet flex items-center justify-center p-5">
    <section className="bg-paper border border-rule rounded-3xl max-w-lg w-full p-7 shadow-xl text-ink">
      <Coins className="w-10 h-10 text-brass mx-auto" aria-hidden="true"/>
      <p className="text-center uppercase tracking-widest text-brass text-xs mt-3">PocketAlbum</p>
      <h1 className="text-center font-serif font-bold text-2xl mt-2">Delete your account and data</h1>
      <p className="text-sm text-secondary mt-3">You can request permanent deletion without reinstalling the app. This removes your account, photos, collections, chat posts, social activity, and associated app data. You will lose access. PocketAlbum may need to remove associated posts from its external Facebook Page separately.</p>
      {submitted?<div role="status" className="text-sm mt-5 text-pine border rounded-xl p-4">
        Your deletion request has been received. Your access has been revoked and deletion is being processed. If you need help, contact PocketAlbum support. Do not create a replacement account while your request is being processed.
      </div>:!loaded?<p role="status" className="mt-5">Loading…</p>:!enabled?
        <p className="mt-5 text-sm" role="status">Deletion is disabled in the local test preview to protect real Firebase accounts. This request page must be served by PocketAlbum's live HTTPS application.</p>:
        identity?<div className="mt-5 space-y-4">
          <p className="text-sm">Verified account: <strong>{identity.email}</strong></p>
          <p className="text-sm">This action cannot be undone. If this is the wrong account, cancel and sign in again.</p>
          <label className="block text-sm">Type DELETE to confirm
            <input aria-label="Type DELETE to confirm" value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="off" className="w-full mt-1 rounded-xl border bg-sheet border-rule p-3"/>
          </label>
          <button type="button" disabled={confirm!=='DELETE'||busy} onClick={()=>void requestDeletion()} className="w-full rounded-xl bg-red-800 text-white py-3 font-semibold disabled:opacity-50">{busy?'Submitting…':'Permanently delete my account'}</button>
          <button type="button" disabled={busy} className="underline text-sm" onClick={()=>{setIdentity(null);setConfirm('');void signOut(auth!)}}>Cancel and use another account</button>
        </div>:<div className="mt-5">
          <p className="text-sm mb-3">To ensure only you can delete your account, sign in again.</p>
          <form onSubmit={e=>{e.preventDefault();void authenticate()}} className="space-y-3">
            <label className="block text-sm">Email address<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} className="w-full mt-1 rounded-xl border bg-sheet border-rule p-3"/></label>
            <label className="block text-sm">Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} className="w-full mt-1 rounded-xl border bg-sheet border-rule p-3"/></label>
            <button type="submit" disabled={!auth||busy} className="w-full rounded-xl bg-pine text-white py-3 font-semibold disabled:opacity-50">Verify account</button>
          </form>
          <button type="button" disabled={!auth||busy} onClick={()=>void authenticate(true)} className="w-full mt-3 border border-rule bg-white rounded-xl py-3 font-semibold disabled:opacity-50">Verify with Google</button>
        </div>}
      {error&&<p role="alert" className="mt-3 text-sm text-red-800 bg-red-100 rounded-lg p-3">{error}</p>}
      <p className="mt-5 text-sm text-secondary">Need help? <a className="underline text-pine" href="mailto:devinjjenkins90@gmail.com">Contact PocketAlbum support</a></p>
      <a href="/" className="block mt-3 underline text-sm text-pine">Return to PocketAlbum</a>
    </section>
  </main>;
}
