// Bump the version whenever the published rules change. Existing collectors
// must acknowledge the new version before they access community features.
export const COMMUNITY_RULES_VERSION = '2026-12-24-v1';
export const COMMUNITY_RULES = [
  'Treat other collectors respectfully. Harassment, threats, bullying, hate speech, and discrimination are not allowed.',
  'Do not post sexually explicit, exploitative, graphically violent, illegal, or otherwise objectionable content. Content exploiting or endangering children is strictly prohibited.',
  'Only upload photographs and other content you have permission to share. Do not disclose other people’s private information, impersonate someone, or distribute malicious or deceptive material.',
  'Keep listings, collection descriptions, and discussions honest. Do not spam, scam, or use PocketAlbum to facilitate illegal transactions.',
  'Use in-app reporting tools to flag objectionable content. Moderators may remove content or restrict accounts that violate these rules. Do not abuse reporting tools or retaliate against reporters.',
] as const;
