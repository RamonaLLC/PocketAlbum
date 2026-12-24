import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { FACEBOOK_PAGE_URL } from '../facebookPage';

const claims = new Map<string, Promise<boolean>>();

export function claimAccountWelcome(userId: string): Promise<boolean> {
  const existing = claims.get(userId);
  if (existing) return existing;
  const request = fetch(`/api/users/${encodeURIComponent(userId)}/welcome`, { method: 'POST' })
    .then(async response => {
      if (!response.ok) throw new Error('Could not load welcome');
      return Boolean((await response.json()).show);
    })
    .finally(() => claims.delete(userId));
  claims.set(userId, request);
  return request;
}

const features = [
  ['Your whole collection', 'US coins, commemoratives and bullion weight, all stored in your virtual albums.'],
  ['Take it anywhere', 'Show your album to anyone, wherever you are.'],
  ['Connect with collectors', 'Live chat and groups for talking coins and sharing albums.'],
  ['News and breaking news', 'Keep up with what’s happening in the hobby.'],
  ['Vote and climb the leaderboard', 'Pick your favorite coin or vote on other collectors’ coins to raise your rank.'],
];

export function WelcomeBanner({ onClose, onOpenAlbum }: { onClose: () => void; onOpenAlbum: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [previousFocus] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      previousFocus?.focus();
    };
  }, [previousFocus]);

  return (
    <dialog ref={dialog} className="welcome-dialog" aria-labelledby="welcome-title"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="welcome-cover">
        <div className="welcome-spine" aria-hidden="true" />
        <div className="welcome-cover-frame">
          <span>The collector’s</span>
          <strong>PocketAlbum</strong>
          <i aria-hidden="true" />
          <span>Coin Album</span>
        </div>
        <button className="welcome-close" type="button" aria-label="Close welcome" onClick={onClose}><X size={25} /></button>
      </div>
      <div className="welcome-body">
        <h1 id="welcome-title">Welcome, fellow collector</h1>
        <p>Thank you for joining PocketAlbum. Built for numismatists, it keeps your collection within reach.</p>
        <div className="welcome-features">
          {features.map(([title, description]) => (
            <section key={title}><h2>{title}</h2><p>{description}</p></section>
          ))}
        </div>
        <aside><strong>Coming soon</strong> World coins, AI grading and more.</aside>
        <p>We welcome your recommendations. Share your ideas and help make this app the numismatics experience you deserve.</p>
        <button className="welcome-open" type="button" onClick={onOpenAlbum}>Open my album</button>
        <a className="welcome-facebook" href={FACEBOOK_PAGE_URL}
          target="_blank" rel="noopener noreferrer">Follow us on Facebook</a>
      </div>
    </dialog>
  );
}
