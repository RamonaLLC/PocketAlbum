# PocketAlbum: email and Google account authentication

This change adds sign-up/sign-in to the existing React + Express application, backed by Firebase Authentication.
It deliberately does not accept an unverified email address or a local-storage profile ID as proof of identity.

## Staging setup (one-time owner steps)

1. Create a separate project at [Firebase Console](https://console.firebase.google.com/) for staging, or use your existing approved Firebase project.
2. Add a Web app in Project settings. Copy **only** the public Web config values to the host environment:
   - `FIREBASE_PROJECT_ID` = projectId
   - `FIREBASE_WEB_API_KEY` = apiKey
   - `FIREBASE_AUTH_DOMAIN` = authDomain
   - `FIREBASE_WEB_APP_ID` = appId
3. Authentication → Sign-in method: enable **Email/Password** and **Google**. Set a support email for Google. Keep one account per email, enable email enumeration protection and set a strong password policy. Customize verification/reset email templates.
4. Authentication → Settings → Authorized domains: add the exact staging hostname. Set up the Google OAuth brand/consent configuration for the app if prompted. Follow [Firebase's Google sign-in instructions](https://firebase.google.com/docs/auth/web/google-signin). Do not paste private OAuth client secrets into ChatGPT or Git.
5. Give the server Application Default Credentials with permission to use Firebase Auth in this project. Prefer the hosting environment's managed service identity. For a non-Google host mount the service-account JSON through the host's secret manager, and set `GOOGLE_APPLICATION_CREDENTIALS` to its private mounted path. Never put that file in this repository or expose it to the client.
6. Set `POCKETALBUM_PUBLIC_ORIGIN` to the exact HTTPS origin serving PocketAlbum (e.g. `https://staging.example.com`, no trailing slash). Configure HTTPS at the hosting proxy and use a fresh, persistent `POCKETALBUM_DB_PATH`. Do not enable preview mode in production.
7. Run `npm ci`, `npm run build`, `npm start` (Node.js 24). Browse the HTTPS staging URL. The app should show the sign-in screen.

In real-account mode the server refuses to start against databases with legacy/demo profiles that lack a verified identity mapping. Back up any existing real collector records and separately plan an owner-verified migration. **Do not delete or replace existing production data.** The demo remains available for local development with `POCKETALBUM_AUTH_MODE=preview npm run dev`; it binds to loopback by default.

## What changed

- Email/password creation, verification email, login, resend verification, password reset.
- Google sign-in with Firebase's web SDK. Email registration asks for first and last name; Google supplies the profile display name. Where a usable name is missing, the app asks for it after verified sign-in. New profiles receive a public First_Last username (e.g. Devin_Jenkins, Devin_Jenkins1, Devin_Jenkins2). Repeat sign-ins use their existing Firebase UID and preserve any username changes.
- All account creation and profile/admin renames enforce app-wide case-insensitive, Unicode-normalized username uniqueness using a SQLite unique index. Existing profiles retain their names unless two canonical names collide, in which case the oldest keeps its name and later profiles receive numeric suffixes. Back up the database before upgrading. Neither names nor email addresses grant administrator privileges.
- Firebase ID tokens exchanged only after recent sign-in and verified email, for server-issued Secure/HttpOnly/SameSite session cookies. Session validity and revocation are checked on protected API calls, with hashed server-side session tracking for logout. No Firebase tokens or passwords in local storage.
- New collector profiles start private, with Facebook publishing disabled. No automatic linkage to demo accounts or admin status based on username.
- Authentication applies to all collection/community API routes outside explicit local demo. Server-side checks bind actor IDs to the session; validate collection ownership and private collection access; restrict group chat and administrator operations. The existing UI remains intact after login.
- Sign-out replaces the production account switcher. Existing profile editing remains available.
- The compiled backend is outside the public static directory.

## Verification

Run:
```sh
npm ci
npm run lint
npm run build
node --import tsx --test tests/auth.test.mjs
node --import tsx --test tests/*.test.mjs
```

The new HTTP integration test exercises account creation/linking, provider rejection, origin checks, session cookies, forged IDs, collection privacy, admin restrictions and sign-out with a simulated Firebase provider. It does **not** verify real Google OAuth, email delivery, or live Firebase project configuration. In HTTPS staging manually verify those flows with test accounts and two devices, including reload, expired sessions, resend and recovery, unauthorized account access, and profile changes. Firebase's recommended [session-cookie implementation](https://firebase.google.com/docs/auth/admin/manage-cookies) is the basis for the flow.

## Remaining before app store submission

This is the web authentication milestone, not a production-certification claim or a completed mobile app release.
- Apple App Review Guideline 4.8: Google login generally requires an equivalent privacy-preserving login option; plan Sign in with Apple for the native iOS release unless a documented exception applies. Native Google/Apple sign-in must use platform-compatible provider flows rather than a popup embedded in a WebView.
- Implement and verify in-app account deletion, associated data deletion, and an external request URL for Google Play. Define account deletion behavior for the Firebase identity, shared social data, retained backups, group ownership, and any previous Facebook posts. Do not simply delete the user row.
- Set up iOS/Android native builds, signing, permissions, photo picker, privacy manifests and stores' data disclosures. Review all API authorization, privacy (including public profile/leaderboard metrics), UGC blocking/reporting/moderation, and dependency/security testing before launch.
- Verify distribution rights for each credit-listed reference image (including 16 external preview images).
- Complete developer account and store testing requirements. Neither store approval can be guaranteed.

Official policy: [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Google Play account deletion](https://support.google.com/googleplay/android-developer/answer/10144311).

## Local PC preview with real Firebase sign-in

Use this only for development/testing with a dedicated test account, never for an internet-facing deployment. Chrome/Edge support Secure cookies on localhost; the app retains the Secure and HttpOnly cookie attributes. The local server binds to 127.0.0.1, checks the exact Host and Origin, and uses one-hour cookie lifetimes. Production rejects the local mode. ([Cookie documentation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie))

1. Check out the `store-compliance` branch in a separate local worktree/copy.
2. Create an ignored local file named `.env.local-auth` (not the .env.example file):
   ```
   FIREBASE_PROJECT_ID=<projectId from Firebase console>
   FIREBASE_WEB_API_KEY=<apiKey from Firebase console>
   FIREBASE_AUTH_DOMAIN=<authDomain from Firebase console>
   FIREBASE_WEB_APP_ID=<appId from Firebase console>
   POCKETALBUM_PUBLIC_ORIGIN=http://localhost:3000
   POCKETALBUM_DB_PATH=data/pocketalbum-auth-local.db
   PORT=3000
   # No private credential is needed for loopback-only testing.
   ```
   Firebase Web SDK values are available in Project settings → Your apps → PocketAlbum Web. This is public client config, not the server credential. The local-only mode uses Firebase signature verification with public signing keys, then issues a random server-side session capped at the ID token expiry (at most one hour). It does not use Admin session-cookie creation or live revocation checks, which remain mandatory in production. Do not use real customer collection data in this mode.
3. In Firebase Authentication → Settings → Authorized domains, verify that `localhost` is present for testing. Remove it from the eventual production project when it is no longer needed.
4. In the new worktree run `npm ci`, `npm run build`, then `npm run start:local-auth`. Open **http://localhost:3000** in Chrome/Edge (not 127.0.0.1). Email/password and Google sign-in should reach the configured Firebase project. Google may need a pop-up permission.
5. Use dedicated test accounts, and sign out when done. Do not point the preview at a live collection database. Do not try to expose the preview via another host or a port forwarding service; use the HTTPS production/staging setup instead.

There is no need to configure a public website to test on localhost. The actual Firebase login requires manual testing with dedicated test accounts. The local-only session is not the production Admin session exchange; production still requires managed credentials and separate verification.

## Dedicated owner/admin account

The local demo admin does not migrate into production. New real users remain ordinary collectors. To provision the owner:

1. Confirm the exact Firebase account in Authentication → Users (the project owner should verify the account's identity and copy its User UID). The UID, not an editable email or username, is authoritative.
2. In the deployment's server-only configuration set `POCKETALBUM_OWNER_FIREBASE_UID` to that exact Firebase UID. Never make this a client-side setting or accept it from an API request. Keep the real value outside Git. The next successful verified sign-in for that UID grants administrator and moderator rights. Every other new account remains a non-admin.
3. To grant the role immediately to an already-created verified local identity, use the same server environment and run:
   ```sh
   node --import tsx scripts/provision-owner-admin.ts
   ```
   In the isolated local preview, use `node --env-file=.env.local-auth --import tsx scripts/provision-owner-admin.ts`. This command requires the existing database and mapped verified UID and refuses to initialize a new database. Reopen or refresh the app.
4. The owner should protect their Google account with two-step verification, use dedicated administrative access, and not share credentials. Removing or changing the configured UID does not revoke existing roles automatically; an authorized operator must explicitly revoke the previous role and its sessions when changing ownership.

The admin role is checked by the API; hiding a client-side menu is not the security boundary.

## Account deletion and Google Play

A production HTTPS deployment serves `/account-deletion` (from account settings and from outside the app). The user verifies their existing Firebase identity again and types DELETE. This is not a deletion-by-email endpoint.

A durable job revokes PocketAlbum sessions, prevents new sessions, deletes the Firebase identity, erases the associated profile, collections, photos, social records and notifications, and transfers leadership of shared groups when a successor exists. Empty groups are removed. Provider outages leave a job pending for automatic retry; no account is reported as fully erased until the primary data and controlled external posts are removed. Local keyless preview deliberately refuses live deletion.

Facebook posts attributable to an account are tracked by post subjects. Pending posts are cancelled; published post IDs are queued for removal from the PocketAlbum Page. If the verified Page connection allows Meta's DELETE API, the worker requests removal. Meta limits API deletion to eligible developers, so the owner must also review pending jobs and manually remove affected posts in Business Manager where needed. The application does not promise to delete third-party copies beyond its control. See [Meta Page Post](https://developers.facebook.com/docs/graph-api/reference/pagepost).

Server operators can list durable jobs with `node --import tsx scripts/list-deletion-jobs.ts`, using an explicit existing `POCKETALBUM_DB_PATH`. After independently confirming the exact post was removed, set `CONFIRMED_REMOVED_FACEBOOK_POST_ID` and run `node --import tsx scripts/confirm-external-post-removal.ts`. The worker will finalize the request. Before launch, test an end-to-end deletion with a dedicated non-owner test account in production-like HTTPS staging, including Firebase outage/retry and controlled Facebook post removal; agree backup-retention and support procedures, then publish the functional external URL in Play Console.

The old source-controlled SQLite sample database is no longer a distributable file. Demo data is seeded when explicitly running preview; always preserve and back up existing local user databases before merging the branch. No local or production database is deleted by this source change, and Git history is not rewritten.
