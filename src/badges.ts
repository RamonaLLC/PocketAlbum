export type BadgeMetric = 'coins' | 'graded' | 'varieties' | 'errors' | 'bullion' | 'colonials'
  | 'messages' | 'votesReceived' | 'votesGiven';
export type EarnedBadge = { id: string; earned_at: string };

export const BADGES: { id: string; name: string; description: string; metric: BadgeMetric; threshold: number }[] = [
  { id: 'first-coin', name: 'First Coin', description: 'Add your first coin.', metric: 'coins', threshold: 1 },
  { id: 'ten-coins', name: 'Ten Coins', description: 'Collect 10 coins.', metric: 'coins', threshold: 10 },
  { id: 'fifty-coins', name: 'Fifty Coins', description: 'Collect 50 coins.', metric: 'coins', threshold: 50 },
  { id: 'hundred-coins', name: 'Hundred Coins', description: 'Collect 100 coins.', metric: 'coins', threshold: 100 },
  { id: 'first-graded', name: 'Graded Coin', description: 'Add a graded coin.', metric: 'graded', threshold: 1 },
  { id: 'first-variety', name: 'Variety Finder', description: 'Add a coin variety.', metric: 'varieties', threshold: 1 },
  { id: 'first-error', name: 'Error Finder', description: 'Add a mint error.', metric: 'errors', threshold: 1 },
  { id: 'first-bullion', name: 'Bullion Collector', description: 'Add a bullion item.', metric: 'bullion', threshold: 1 },
  { id: 'first-colonial', name: 'Historical Collector', description: 'Add a colonial, territorial or pattern piece.', metric: 'colonials', threshold: 1 },
  { id: 'first-message', name: 'Conversation Starter', description: 'Send your first chat message.', metric: 'messages', threshold: 1 },
  { id: 'first-vote-given', name: 'Collector Supporter', description: 'Vote for another collection.', metric: 'votesGiven', threshold: 1 },
  { id: 'first-vote-received', name: 'Collector Recognition', description: 'Receive a collection vote.', metric: 'votesReceived', threshold: 1 },
  { id: 'ten-votes', name: 'Ten Votes', description: 'Receive 10 collection votes.', metric: 'votesReceived', threshold: 10 },
];
