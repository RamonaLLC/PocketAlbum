import React, { useState } from 'react';
import type { FacebookConnectionInfo } from '../../types.ts';
import { connectFacebookPage, disconnectFacebookPage, testFacebookConnection } from '../../utils/api.ts';
import { FACEBOOK_PAGE_ID } from '../../facebookPage';

type Props = {
  connection: FacebookConnectionInfo | null;
  adminId: string;
  refresh: () => Promise<void>;
};

export function PagePublishing({ connection, adminId, refresh }: Props) {
  const [pageId, setPageId] = useState(FACEBOOK_PAGE_ID);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState('');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const verified = connection?.status === 'connected';
  const active = connection?.posting_mode === 'auto';

  async function run(action: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      setNotice(await action());
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Page request failed.');
    } finally {
      setBusy(false);
    }
  }

  async function send(path: string, body: object) {
    const response = await fetch('/api/facebook/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, page_id: connection?.page_id, admin_id: adminId }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || data.message || 'Request failed.');
    return data;
  }

  function connect(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const token = String(new FormData(e.currentTarget).get('pageToken') ?? '').trim();
    const field = e.currentTarget.elements.namedItem('pageToken');
    if (field instanceof HTMLInputElement) field.value = '';
    void run(async () => (await connectFacebookPage({ admin_id: adminId, page_id: pageId.trim(), access_token: token })).message);
  }

  if (!connection) return <p role="status">Use the local browser that manages this Page to view its connection.</p>;
  return <div className="space-y-4 text-sm text-ink">
    <section className="rounded-2xl bg-sheet border border-rule/50 p-4 space-y-3">
      <h3 className="text-2xl font-serif">{verified ? connection.page_name : 'Connect a Facebook Page'}</h3>
      {verified ? <>
        <p>Page {connection.page_id} · {active ? 'Publishing enabled' : 'Publishing paused'}</p>
        <div className="flex flex-wrap gap-3">
          <button disabled={busy} className="underline" onClick={() => run(async () => (await testFacebookConnection()).message)}>Verify connection</button>
          <button disabled={busy} className="text-rose-800 underline" onClick={() => run(async () => (await disconnectFacebookPage()).message)}>Disconnect Page</button>
        </div>
        {connection.last_error_message && <p role="alert">{connection.last_error_message}</p>}
        {connection.last_successful_post && <p>Last published {new Date(connection.last_successful_post).toLocaleString()}</p>}
      </> : <>
        <p className="text-secondary">Verify your Page with Meta. Verification sends no posts. The access token stays in server memory until disconnection or restart.</p>
        <form className="space-y-3" onSubmit={connect} autoComplete="off">
          <label className="block">Facebook Page ID
            <input required inputMode="numeric" pattern="[0-9]+" value={pageId} onChange={e => setPageId(e.target.value)}
              className="block w-full mt-1 rounded-xl border border-rule/60 p-2.5" />
          </label>
          <label className="block">Page access token
            <input type="password" required name="pageToken" autoComplete="off" placeholder="Enter privately on this PC"
              className="block w-full mt-1 rounded-xl border border-rule/60 p-2.5" />
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <button disabled={busy} className="px-4 py-3 rounded-xl bg-pine text-sheet">Verify Page</button>
            <a className="text-pine underline" target="_blank" rel="noreferrer" href="https://developers.facebook.com/tools/explorer/">Open Meta Graph API Explorer</a>
          </div>
        </form>
        {connection.server_configured && <button className="underline" disabled={busy}
          onClick={() => run(async () => (await connectFacebookPage({ admin_id: adminId })).message)}>Verify server credentials</button>}
      </>}
    </section>
    {notice && <p role="status" className="p-3 rounded-xl bg-wash">{notice}</p>}
    <section className="rounded-2xl bg-linen p-4 space-y-3">
      <h3 className="font-serif text-xl">Page schedule</h3>
      <p><b>Daily at 15:00 UTC</b> · Highest-voted coin in the preceding 24 hours.</p>
      <p><b>Sunday at 00:00 UTC</b> · Top three collectors by weekly collection votes.</p>
      <p><b>First coin</b> · One welcome when a collector adds their first coin.</p>
      <p className="text-secondary">Only eligible public collections are featured. Results with no votes are skipped. Keep the server running for scheduled posts.</p>
      {verified && <button disabled={busy} className="px-4 py-3 rounded-xl bg-pine text-sheet" onClick={() => run(async () => {
        await send('publishing', {mode: active ? 'paused' : 'auto'});
        return active ? 'Publishing paused.' : 'Publishing enabled for future events.';
      })}>{active ? 'Pause publishing' : 'Enable publishing on ' + connection.page_name}</button>}
    </section>
    <section className="space-y-2">
      <h3 className="font-serif text-xl">Admin post</h3>
      <textarea className="block w-full bg-sheet rounded-xl border border-rule/60 p-3" rows={4}
        value={draft} maxLength={5000} aria-label="Admin post" placeholder="Write a public Page update…"
        onChange={e => { setDraft(e.target.value); setRequestId(crypto.randomUUID()); }} />
      <button className="bg-pine px-4 py-3 text-sheet rounded-xl disabled:opacity-50" disabled={busy || !active || !draft.trim()}
        onClick={() => run(async () => {
          const result = await send('admin-post', {content: draft, request_id: requestId});
          setDraft(''); setRequestId(crypto.randomUUID());
          return result.message;
        })}>Publish to {verified ? connection.page_name : 'Facebook'}</button>
    </section>
  </div>;
}
