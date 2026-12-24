# PocketAlbum privacy notice — pre-release draft for owner review

**Not a finalized public privacy policy.** Operator and contact, and the adult-only age policy, are confirmed by Devin. Confirm deployment providers, retention/backup periods, legal bases and regional rights before publishing. Do not use this draft in a store listing as if those details have been verified.

PocketAlbum is a coin-collecting app for organizing collections and connecting with other collectors. PocketAlbum is operated by Ramona LLC. The confirmed public privacy, support and safety contact is devinjjenkins90@gmail.com. PocketAlbum is intended only for adults aged 18 and older.

## Information used by the app

- We ask for a self-reported date of birth to check adult eligibility before access. The date is not retained in the app database. We store a short-lived eligibility check token and, for an eligible account, an eligibility confirmation and timestamp. Ineligible users cannot create an app session.
- Firebase Authentication processes account email, sign-in method and account identifiers to provide account creation, verification, sign-in and password recovery. PocketAlbum's server verifies the authentication result and manages sessions. Passwords are handled by Firebase, not stored in PocketAlbum's SQLite database.
- We use your first and last name (entered at email registration or supplied by Google) to generate a unique public collector username. You can change your username in profile settings; when the default name is taken, a number is appended. Firebase may retain your account display name. Your profile may include a profile photo and description. You may add photos, grading, certification, and notes about your coin, bullion and colonial items.
- Community features use messages, images, group memberships, friends, votes, reports, notifications and suggestions. We record community-rule acceptance, user blocks, moderation reports and actions, and temporary or permanent access restrictions to operate a safe community. Moderators may review reported content and administrators can restrict accounts, remove public content or change rule-violating usernames. New collection profiles default to private. Public profile and shared community information may be visible to other collectors depending on your settings. Avoid including sensitive personal or financial information in public notes, usernames or messages.
- Firebase/Google support authentication and related delivery. The app uses reference images and news feeds from external sources; requests to those sites may disclose network/device information to the relevant providers. If you opt into Facebook Page sharing, selected collecting achievements or public leaderboard results may appear on PocketAlbum's Facebook Page. Sharing is initially off for new real accounts.
- The current code does not integrate app-store purchases, advertising or Google Analytics collection. Recheck the final mobile SDKs, analytics settings and deployment logging before filing privacy disclosures.

## Account deletion and choices

In the live PocketAlbum application go to Account settings → Delete account and data. Its website will also provide the `/account-deletion` page for signing in again and submitting a verified request without installing an app. The request deletes account access, associated profile and collection records, photos, social activity and other associated data. The operator processes controlled external posts associated with the account; others may retain independent copies outside PocketAlbum's control. The server records pending jobs until processing succeeds. The operator must finalize and publish a specific retention/backup policy, including any legitimate security/regulatory retention periods and deletion timelines before submission.

For help with data rights, account access or deletion, contact the support address above. Do not send passwords or security codes by email.

## Release owner checklist

- [x] Confirm legal operator (Ramona LLC) and public contact (devinjjenkins90@gmail.com). Confirm any additional legally required address.
- [ ] Confirm hosting provider, region, Firebase production project and actual logging/analytics configuration.
- [ ] Confirm exact retention periods and backup expiration (daily online backup and proposed 30-day rotation support are available), user rights and applicable contact procedures.
- [x] Confirm minimum age/target audience (18+); neutral age check and community rules implemented. Owner must review final terms and safety procedures.
- [ ] Verify external post deletion and data processor obligations, and reconcile the policy to final mobile permissions/SDKs.
- [ ] Publish a non-PDF publicly accessible policy page and enter its URL in Play Console; include an accessible link in the app.
