import React from 'react';
import { Award, Coins, Gem, MessageCircle, ThumbsUp, LockKeyhole } from 'lucide-react';
import { BADGES, type EarnedBadge } from '../badges';

export function BadgeCase({ badges }: { badges: EarnedBadge[] }) {
  const earned = new Map(badges.map(badge => [badge.id, badge]));
  return (
    <section className="badge-case" aria-label="Collector badges">
      <h3><Award size={17} />Collector badges <span>{earned.size} / {BADGES.length}</span></h3>
      {earned.size === 0 && <p className="text-sm text-secondary">No badges earned yet.</p>}
      <div className="badge-grid">
        {BADGES.filter(badge => earned.has(badge.id)).map(badge => {
          const Icon = badge.metric === 'messages' ? MessageCircle
            : badge.metric === 'votesGiven' || badge.metric === 'votesReceived' ? ThumbsUp
            : badge.metric === 'bullion' ? Gem : Coins;
          return <div className="badge-item" key={badge.id} title={badge.description}>
            <Icon size={18} /><span><strong>{badge.name}</strong><small>{badge.description}</small></span>
          </div>;
        })}
      </div>
      <details>
        <summary>Available badges</summary>
        <div className="badge-grid">
          {BADGES.filter(badge => !earned.has(badge.id)).map(badge => (
            <div className="badge-item badge-locked" key={badge.id}>
              <LockKeyhole size={16} /><span><strong>{badge.name}</strong><small>{badge.description}</small></span>
            </div>
          ))}
          {earned.size === BADGES.length && <p className="text-sm">All badges earned.</p>}
        </div>
      </details>
    </section>
  );
}
