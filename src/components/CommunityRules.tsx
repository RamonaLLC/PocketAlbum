import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { COMMUNITY_RULES, COMMUNITY_RULES_VERSION } from '../../shared/communityRules.ts';

export function CommunityRulesText() {
  return <ul className="list-disc pl-5 space-y-3 text-sm leading-relaxed">
    {COMMUNITY_RULES.map(rule => <li key={rule}>{rule}</li>)}
  </ul>;
}

export function CommunityRules({ onAccept, onLogout }: {onAccept:()=>Promise<void>; onLogout:()=>Promise<void>}) {
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (action: ()=>Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); } catch { setError('Could not complete this request. Please try again.'); }
    finally { setBusy(false); }
  };
  return <main className="min-h-screen bg-sheet flex items-center justify-center p-5">
    <section className="bg-paper border border-rule rounded-3xl max-w-lg w-full p-7 shadow-xl">
      <ShieldCheck className="w-10 h-10 mx-auto text-brass" aria-hidden="true" />
      <h1 className="text-2xl text-center font-semibold mt-3 mb-2">PocketAlbum Community Rules</h1>
      <p className="text-sm mb-4">Read and accept these rules before using the community or sharing content.</p>
      <CommunityRulesText />
      <p className="text-xs mt-4 text-secondary">Rules version: {COMMUNITY_RULES_VERSION}</p>
      <label className="flex items-start gap-3 my-5 text-sm">
        <input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} disabled={busy} />
        <span>I have read and agree to follow the PocketAlbum Community Rules.</span>
      </label>
      {error && <p role="alert" className="text-sm text-red-700 mb-3">{error}</p>}
      <button type="button" className="w-full bg-brass text-white rounded-lg p-3 font-semibold disabled:opacity-50" disabled={!accepted || busy} onClick={()=>void run(onAccept)}>Accept and continue</button>
      <button type="button" className="w-full underline mt-4 text-sm" disabled={busy} onClick={()=>void run(onLogout)}>Sign out</button>
      <a className="block text-center underline mt-3 text-sm" href="/privacy">Privacy notice</a>
      <a className="block text-center underline mt-3 text-sm" href="/account-deletion">Request account deletion</a>
    </section>
  </main>;
}

export function CommunityRulesPage() {
  return <main className="min-h-screen bg-sheet flex items-center justify-center p-5">
    <section className="bg-paper border border-rule rounded-3xl max-w-lg w-full p-7">
      <h1 className="text-2xl font-semibold mb-4">PocketAlbum Community Rules</h1>
      <CommunityRulesText />
      <p className="text-xs mt-4">Rules version: {COMMUNITY_RULES_VERSION}</p>
      <a className="block underline mt-4" href="/child-safety">Child safety standards and reporting contact</a>
      <a className="block underline mt-4" href="/">Return to PocketAlbum</a>
    </section>
  </main>;
}
