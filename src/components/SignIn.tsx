import React, { useEffect, useState } from 'react';
import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app';
import { getAuth, setPersistence, inMemoryPersistence, GoogleAuthProvider, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signInWithPopup, sendEmailVerification, sendPasswordResetEmail, signOut, updateProfile, type User as FirebaseUser } from 'firebase/auth';
import {AgeScreen} from './AgeScreen';
import { Coins } from 'lucide-react';

export type AccountConfig = { mode: 'preview' } | { mode: 'firebase'; firebase: FirebaseOptions };

async function startSession(user: FirebaseUser, names?: {firstName:string;lastName:string}) {
  const response = await fetch('/api/auth/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: await user.getIdToken(true), ...names }),
  });
  if(response.status===403){const data=await response.json().catch(()=>({}));if(data.code==='AGE_CHECK_REQUIRED')throw Object.assign(new Error('Age check required.'),{code:'pocketalbum/age-check'});}
  if (response.status===422) throw Object.assign(new Error('Your first and last name are required.'),{code:'pocketalbum/name-required'});
  if (response.status===403) throw Object.assign(new Error('Account access restricted.'),{code:'pocketalbum/restricted'});
  if (!response.ok) throw new Error('Cannot start your session. Verify your email and try again.');
  const { userId } = await response.json();
  return userId as string;
}

export function SignIn({ config, onSignedIn }: {
  config: FirebaseOptions; onSignedIn: (id: string) => Promise<void>;
}) {
  const [ageEligible,setAgeEligible]=useState<boolean|null>(null);
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName,setFirstName]=useState('');
  const [lastName,setLastName]=useState('');
  const [pendingUser,setPendingUser]=useState<FirebaseUser|null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [auth, setAuth] = useState<ReturnType<typeof getAuth> | null>(null);
  useEffect(()=>{
    let alive=true;
    fetch('/api/auth/age-status',{cache:'no-store'}).then(r=>r.ok?r.json():{}).then((data:any)=>{if(alive)setAgeEligible(data.eligible===true);}).catch(()=>{if(alive)setAgeEligible(false);});
    return()=>{alive=false;};
  },[]);
  useEffect(() => {
    if(!ageEligible)return;
    const app = getApps().find(a => a.name === 'pocketalbum') ?? initializeApp(config, 'pocketalbum');
    const instance = getAuth(app);
    setPersistence(instance, inMemoryPersistence).then(() => setAuth(instance))
      .catch(() => setProblem('Sign-in is unavailable. Please try again later.'));
  }, [config,ageEligible]);

  async function run(action: 'submit' | 'google' | 'resend' | 'name') {
    if (!auth || busy) return;
    setBusy(true); setMessage(''); setProblem('');
    let sessionUser: FirebaseUser | null = pendingUser;
    try {
      if (action === 'name' && pendingUser) {
        const id=await startSession(pendingUser,{firstName:firstName.trim(),lastName:lastName.trim()});
        await signOut(auth); setPendingUser(null); await onSignedIn(id); return;
      }
      if (action === 'google') {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const result = await signInWithPopup(auth, provider);
        sessionUser = result.user;
        const id = await startSession(result.user);
        await signOut(auth);
        await onSignedIn(id);
        return;
      }
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setMessage('If an account exists, check your inbox for a password reset link.');
        return;
      }
      if (mode === 'register') {
        if (!/\p{L}/u.test(firstName.trim()) || !/\p{L}/u.test(lastName.trim())) {setProblem('Enter your first and last name.');return;}
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(result.user,{displayName:firstName.trim()+' '+lastName.trim()});
        await sendEmailVerification(result.user);
        await signOut(auth);
        setMode('login');
        setPassword('');
        setMessage('Check your inbox and verify your email, then sign in.');
        return;
      }
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!result.user.emailVerified) {
        if (action === 'resend') await sendEmailVerification(result.user);
        setMessage(action === 'resend' ? 'Verification email sent. Check your inbox.' : 'Verify your email first. You can resend the verification email below.');
        await signOut(auth);
        return;
      }
      sessionUser = result.user;
      const id = await startSession(result.user);
      await signOut(auth);
      await onSignedIn(id);
    } catch (err: any) {
      const code = err?.code;
      if(code==='pocketalbum/name-required'&&sessionUser){setPendingUser(sessionUser);setProblem('Enter your first and last name to create your username.');return;}
      await signOut(auth).catch(() => {});setPendingUser(null);
      if(code==='pocketalbum/age-check'){setAgeEligible(false);setProblem('Please confirm eligibility again.');}
      else if (code==='pocketalbum/restricted') {
        setProblem('This PocketAlbum account is restricted. Contact the administrator or request account deletion below.');
      } else if (mode === 'reset' && code === 'auth/user-not-found') {
        setMessage('If an account exists, check your inbox for a password reset link.');
      } else if (code === 'auth/account-exists-with-different-credential') {
        setProblem('An account already uses that email. Sign in using your original method.');
      } else if (code === 'auth/popup-blocked' || code === 'auth/popup-closed-by-user') {
        setProblem('Google sign-in did not complete. Allow the sign-in window and try again.');
      } else if (code === 'auth/too-many-requests') {
        setProblem('Too many attempts. Wait a moment and try again.');
      } else if (code === 'auth/weak-password') {
        setProblem('Choose a stronger password.');
      } else {
        setProblem('Could not complete sign-in. Check your details or try resetting your password.');
      }
    } finally { setBusy(false); }
  }

  const switchMode = (next: typeof mode) => {
    setMode(next); setMessage(''); setProblem(''); setPassword('');
  };
  if(ageEligible===null)return <main className="min-h-screen bg-sheet flex items-center justify-center">Checking eligibility…</main>;
  if(!ageEligible)return <AgeScreen onEligible={()=>setAgeEligible(true)}/>;
  const nameFields = <>
    <p className="text-sm text-secondary">Your first and last name will form your public PocketAlbum username. You can change it in your profile.</p>
    <label className="block text-sm text-ink">First name<input required autoComplete="given-name" maxLength={100} value={firstName} onChange={e=>setFirstName(e.target.value)} className="w-full mt-1 rounded-xl border border-rule bg-sheet p-3 text-ink" /></label>
    <label className="block text-sm text-ink">Last name<input required autoComplete="family-name" maxLength={100} value={lastName} onChange={e=>setLastName(e.target.value)} className="w-full mt-1 rounded-xl border border-rule bg-sheet p-3 text-ink" /></label>
  </>;
  if(pendingUser)return <main className="min-h-screen bg-sheet flex items-center justify-center p-5"><section className="bg-paper border border-rule rounded-3xl max-w-md w-full p-7 shadow-xl"><h1 className="font-serif font-bold text-2xl text-ink mb-4">Complete your account</h1>{problem&&<p role="alert" className="text-sm text-red-800 mb-3">{problem}</p>}<form className="space-y-3" onSubmit={e=>{e.preventDefault();void run('name');}}>{nameFields}<button type="submit" disabled={busy} className="w-full bg-pine text-white rounded-xl py-3 font-semibold">Continue</button><button type="button" disabled={busy} className="underline text-pine" onClick={()=>{if(auth)void signOut(auth);setPendingUser(null);setProblem('');}}>Cancel</button></form></section></main>;
  const title = mode === 'register' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Welcome to PocketAlbum';
  return (
    <main className="min-h-screen bg-sheet flex items-center justify-center p-5">
      <section className="bg-paper border border-rule rounded-3xl max-w-md w-full p-7 shadow-xl">
        <a href="/privacy" className="block text-right text-xs underline">Privacy notice</a>
        <a href="/community-rules" className="block text-right text-xs underline">Community rules</a>
        <Coins className="w-10 h-10 mx-auto text-brass" aria-hidden="true" />
        <p className="text-center text-xs uppercase tracking-widest text-brass mt-3">PocketAlbum · Field Guide</p>
        <h1 className="text-center font-serif font-bold text-2xl text-ink mt-2">{title}</h1>
        <p className="text-center text-sm text-secondary mt-2 mb-5">Your collection, all in one place.</p>
        {message && <p role="status" className="text-sm text-pine bg-sheet p-3 rounded-lg mb-3">{message}</p>}
        {problem && <p role="alert" className="text-sm text-red-800 bg-red-100 p-3 rounded-lg mb-3">{problem}</p>}
        <form onSubmit={e => { e.preventDefault(); void run('submit'); }} className="space-y-3">
          {mode === 'register' && nameFields}
          <label className="block text-sm text-ink">Email
            <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}
              className="w-full mt-1 rounded-xl border border-rule bg-sheet p-3 text-ink" />
          </label>
          {mode !== 'reset' && <label className="block text-sm text-ink">Password
            <input type="password" required minLength={mode === 'register' ? 8 : undefined}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password} onChange={e => setPassword(e.target.value)}
              className="w-full mt-1 rounded-xl border border-rule bg-sheet p-3 text-ink" />
          </label>}
          <button type="submit" disabled={!auth || busy} className="w-full bg-pine text-white rounded-xl py-3 font-semibold disabled:opacity-50">
            {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}
          </button>
          {mode === 'login' && <div className="flex justify-between text-sm gap-2">
            <button type="button" disabled={busy} onClick={() => switchMode('reset')} className="text-pine underline">Forgot password?</button>
            <button type="button" disabled={busy || !auth || !email || !password} onClick={() => void run('resend')} className="text-pine underline">Resend verification</button>
          </div>}
        </form>
        {mode !== 'reset' && <>
          <div className="text-center my-4 text-sm text-secondary">or</div>
          <button type="button" disabled={!auth || busy} onClick={() => void run('google')}
            className="w-full rounded-xl border border-rule text-ink bg-white py-3 font-semibold disabled:opacity-50">
            Continue with Google
          </button>
          <p className="text-xs text-secondary mt-2">New Google accounts use your Google profile name as a public username, which you can change later.</p>
        </>}
        <p className="mt-5 text-center text-sm text-secondary">
          {mode === 'login' ? <>New to PocketAlbum? <button className="text-pine underline font-semibold" disabled={busy} onClick={() => switchMode('register')}>Create account</button></>
          : <button className="text-pine underline font-semibold" disabled={busy} onClick={() => switchMode('login')}>Back to sign in</button>}
        </p>
        <a href="/account-deletion" className="block mt-4 text-center text-sm text-secondary underline">Delete account and data</a>
      </section>
    </main>
  );
}
