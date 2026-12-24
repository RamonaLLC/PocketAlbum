import { formatOunces } from '../utils/bullion.ts';
import React, { useRef } from 'react';
import { BookOpen, Facebook, MessageCircle, Newspaper, Plus, Search, Settings, Trophy, Users, X } from 'lucide-react';
import type { User } from '../types';
import { BadgeCase } from './BadgeCase';

const sections = [
  { id: 'collection', label: 'Collection', Icon: BookOpen },
  { id: 'leaderboards', label: 'Leaders', Icon: Trophy },
  { id: 'chat', label: 'Chat', Icon: MessageCircle },
  { id: 'news', label: 'News', Icon: Newspaper },
] as const;

export type Section = typeof sections[number]['id'];

export function FieldGuideHeader({ user, friends, pending, searching, onSearch, onSettings, onFriends, onAdmin, onRefreshProfile }: {
  user: User;
  friends: number;
  pending: number;
  searching: boolean;
  onSearch: () => void;
  onSettings: () => void;
  onFriends: () => void;
  onAdmin: () => void;
  onRefreshProfile: () => void;
}) {
  const profile = useRef<HTMLDialogElement>(null);
  function open(action: () => void) {
    profile.current?.close();
    action();
  }
  return (
    <header className="guide-header">
      <div className="masthead">
        <button type="button" aria-label={searching ? 'Close search' : 'Search collection'}
          aria-expanded={searching} onClick={onSearch}>
          {searching ? <X /> : <Search />}
        </button>
        <div className="wordmark">
          <img src="/icon.svg" width="27" height="27" alt="" />
          <span>PocketAlbum</span>
        </div>
        <button type="button" aria-label={'Profile and friends, ' + user.username}
          aria-haspopup="dialog" onClick={() => { onRefreshProfile(); profile.current?.showModal(); }}>
          <span className="monogram">{Array.from(user.username)[0]?.toUpperCase()}</span>
          {pending > 0 && <span className="request-dot">{pending}</span>}
        </button>
      </div>
      <dialog ref={profile} className="profile-sheet" aria-labelledby="profile-name"
        onClick={e => { if (e.target === e.currentTarget) profile.current?.close(); }}>
        <div className="p-6 relative">
          <button className="absolute top-3 right-3 rounded-full p-2 hover:bg-linen" aria-label="Close profile"
            onClick={() => profile.current?.close()}><X size={20} /></button>
          <img className="size-20 rounded-full mx-auto object-cover" referrerPolicy="no-referrer"
            src={user.profile_photo} alt="" />
          <h2 id="profile-name" className="text-3xl mt-3 text-center wrap-anywhere">{user.username}</h2>
          <p className="text-center text-secondary text-sm">Member since {new Date(user.created_at)
            .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</p>
          <p className="my-4 text-sm leading-relaxed wrap-anywhere">{user.about_me}</p>
          <ProfileStats user={user} />
          <div className="profile-links">
            <button onClick={() => open(onSettings)}><Settings />Account settings</button>
            <button onClick={() => open(onFriends)}><Users />Manage friends ({friends})
              {pending > 0 && <span>{pending} pending</span>}
            </button>
            {Boolean(user.is_admin) && <button id="admin-fb-automation-header-btn" onClick={() => open(onAdmin)}>
              <Facebook />Facebook automation
            </button>}
          </div>
        </div>
      </dialog>
    </header>
  );
}

export function ProfileStats({ user }: { user: User }) {
  // Same points as the Leaders view, which returns the calculated score.
  const score = user.score ?? ((user.coins_count ?? 0) * 10 + (user.graded_count ?? 0) * 15
    + (user.bullion_count ?? 0) * 8 + (user.colonials_count ?? 0) * 12 + (user.total_votes ?? 0) * 25);
  return <>
    {user.account_info && <p className="mb-4 text-secondary text-xs leading-relaxed wrap-anywhere">{user.account_info}</p>}
    <dl className="profile-stats">
      <div><dt>Coins</dt><dd>{user.coins_count ?? 0}</dd></div>
      <div><dt>Graded</dt><dd>{user.graded_count ?? 0}</dd></div>
      <div><dt>Bullion</dt><dd>{formatOunces(user.bullion_oz ?? 0)}</dd></div>
      <div><dt>Colonials</dt><dd>{user.colonials_count ?? 0}</dd></div>
      <div><dt>Votes</dt><dd>{user.total_votes ?? 0}</dd></div>
      {user.weekly_votes != null && <div><dt>This week</dt><dd>{user.weekly_votes}</dd></div>}
      <div><dt>Score</dt><dd>{score}</dd></div>
    </dl>
    <BadgeCase badges={user.badges ?? []} />
  </>;
}

export function AlbumHeading({ user }: { user: User }) {
  const count = user.coins_count ?? 0;
  return (
    <div className="album-heading">
      <h1>{user.username}’s <em>album</em></h1>
      <div className="album-totals">
        <span>{count} {count === 1 ? 'coin' : 'coins'}</span>
        <span>{user.graded_count ?? 0} graded</span>
        <span>{formatOunces(user.bullion_oz ?? 0)} of bullion</span>
      </div>
    </div>
  );
}

export function FieldGuideNav({ active, onSelect, onAdd }: {
  active: Section;
  onSelect: (section: Section) => void;
  onAdd?: () => void;
}) {
  return (
    <nav className="guide-navigation" aria-label="PocketAlbum">
      <div>
        {sections.map(({ id, label, Icon }) => (
          <React.Fragment key={id}>
            {id === 'chat' && onAdd && (
              <button id="quick-add-coin-fab" className="quick-add" onClick={onAdd}
                title="Quick add coin" aria-label="Quick add coin"><Plus /></button>
            )}
            <button aria-current={active === id ? 'page' : undefined} onClick={() => onSelect(id)}>
              <Icon />{label}
            </button>
          </React.Fragment>
        ))}
      </div>
    </nav>
  );
}
