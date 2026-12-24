# PocketAlbum – Google Play preparation

**Not an approval or an authorization to publish.** Google Play is first; production hosting was deferred by the owner. Code and store drafts can be prepared before hosting; a working signed Android app, public policy and deletion URLs, and live tests cannot be verified until a deployment exists.

## Android application
- Proposed package ID: `com.ramonallc.pocketalbum` (confirm before creating the app in Play Console; do not register a placeholder).
- Version name 1.0.0, version code 1, target SDK 36, minimum SDK 24. Debug APK and debug AAB compiled and inspected with aapt/apksigner/jarsigner; Android lint reported zero errors and one pinned Gradle-version warning. The development package has a separate .preview ID, no native libraries, and no broad storage/photo permissions. This does not certify the final signed AAB or device behavior. Verify policy again at submission: [target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878).
- Trusted Web Activity using the Chrome team's Android Browser Helper, not an embedded WebView. This preserves browser-based Google OAuth. A public offline-only screen is cached; no private data or authenticated API response is stored by the service worker. Verify supported installed browsers and real Android Google sign-in, camera/gallery picking, uploads, rotation, back, network failures, accessible navigation, and account deletion.
- Android and PWA icons are raster exports of the existing PocketAlbum mark; no new proprietary image source.
- Android association is served at `/.well-known/assetlinks.json` only with approved package ID and valid public certificate fingerprint(s). Configure the actual Play app-signing certificate after provisioning Play App Signing. Do not use an upload key's fingerprint in its place.
- Build and sign the AAB following [Android signing](https://developer.android.com/studio/publish/app-signing) and [Trusted Web Activities](https://developer.android.com/develop/ui/views/layout/webapps/trusted-web-activities). Verify 64-bit and [16KB page size](https://developer.android.com/guide/practices/page-sizes) against the final bundle, including SDK dependencies.

### Proposed store listing copy (owner review)
**App name:** PocketAlbum

**Short description:** Organize your coin collection, explore albums and connect with collectors.

**Full description:**

PocketAlbum is a digital field guide and collection organizer for coin enthusiasts.

• Organize US coins into interactive date and mint albums; track graded coins, varieties, errors and individual specimens.  
• Record bullion, colonial coins, territorial issues and commemoratives alongside your collection.  
• Add photographs, grading details and collecting notes.  
• Explore catalog references, compare coins and follow your collecting progress.  
• Connect with friends and collecting communities, participate in discussions and view community leaderboards.  
• Control collection visibility and manage your account.

PocketAlbum is a collection organizer, not an appraisal, dealer, or financial advisory service. Coin descriptions and reference images are provided for collecting education, not authentication or valuation.

**Category:** Lifestyle (proposed; confirm in console).
**Assets:** 512×512 app icon available. 1024×500 feature graphic is included at `store-assets/feature-graphic.png`; take final live Android screenshots and review listing details before upload. Do not use photos lacking permitted distribution rights.

## Data Safety worksheet – draft, not submitted
Google Play answers must reflect actual deployment and included SDKs. [Google's Data Safety instructions](https://support.google.com/googleplay/android-developer/answer/10787469).

| Data category | Current observed purpose | Preliminary treatment / confirm in release |
|---|---|---|
| Name, email, user ID, username | Real account creation, Google sign-in, recovery, profile, moderation | First/last names generate a public, editable unique username; Firebase may retain the display name. Collected by Firebase/server for account management. Confirm Firebase data practices and authentication settings. |
| Photos and user-generated content | Coin collection, profile, bullion/colonial entries, chat and images | Collected when uploaded. User-facing sharing depends on settings; confirm sharing classification, content visibility, moderation and deletion. |
| Community activity | Friends, votes, group membership, chat, reports, blocks, notification history, suggestions | Collected for app functionality and safety. Audit records support security and moderation. Review retention and deletion. |
| Diagnostics and device/network metadata | Deployment logs and Firebase/provider security signals | Confirm specific logging, crash/analytics SDKs, retention and whether data is linked to identity. Do not claim none until verified. |
| External service sharing | Firebase auth, optional Facebook Page posts, external news/links | Determine service-provider exception where applicable, and actual third-party sharing. Verify opt-in and public post behavior. |
| Financial or payment data | None observed in current app source | No digital payments or billing integration currently. Coin metadata/grade is not financial account data, but free-text notes may contain sensitive user content. Reassess if monetization changes. |

- Verify in-transit encryption on deployed HTTPS; no claims about encryption at rest until actual disk/backup setup verified.
- Final Data Safety form needs owner review and accurate required/optional data, purposes, sharing, deletion contact/process, provider SDK declarations.
- Refer to GOOGLE_CLOUD_HANDOFF.md and deploy/privacy-notice-template.txt for the deployment and approved policy steps. Confirm finalized privacy notice can load at `/privacy` and external deletion page at `/account-deletion`, without installing the app. The pre-release privacy page intentionally refuses to pretend an unapproved policy is final.
- Owner confirmed Ramona LLC, devinjjenkins90@gmail.com (public privacy/support/safety contact), and minimum age 18. Hosting region, log/backup retention and final policy wording still need confirmation. Do not publish a personal email unless explicitly approved for this purpose.

## Community safety and moderation
- Account creation requires versioned rules acceptance; report profiles, coin/bullion/colonial content and groups; chat messages already have report and review flows.
- Block collectors from profiles, chats, social invitations/interactions and mutual visibility; unblock in settings.
- Admin Hub: review reports, restore hidden content, ban/suspend accounts, force username changes, remove/restore messages, lock/archive/restore groups; audit reasons. Group/message removal is reversible visibility restriction, not destructive storage deletion.
- Public child safety standards at /child-safety explicitly prohibit CSAE/CSAM and list confirmed designated safety email. Child safety reports are prioritized for review. Confirm a named, staffed safety point of contact (the public mailbox is approved but staffing is not verified), and actual procedures to act on confirmed CSAM and report to NCMEC or the relevant regional authority under applicable laws; do not submit self-certifications before those are in place as required by [Google Child Safety Standards](https://support.google.com/googleplay/android-developer/answer/9878809).
- Confirm moderator staffing and turnaround for objectionable content, safety contact/escalation procedures, child safety/age obligations and review live behavior. For regularly posted external Facebook content, confirm manual removal when moderation requires it. [Google UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937).
- Adult-only audience 18+ confirmed. In Play Console, select the 18-and-over target audience and enable Restrict minor access where applicable; answer IARC content-rating questions independently and accurately. [Target audience settings](https://support.google.com/googleplay/android-developer/answer/9867159). Neutral date-of-birth screen and server-side eligibility control implemented; only age eligibility evidence is retained, not the entered date. It is self-reported age, not independent identity verification.

## Release gate
- [ ] Review and integrate any original PC-only UI changes after backing up the private collector database; do not merge a sample or production DB.
- [ ] Confirm final package ID and hosted HTTPS origin; enable scoped managed Firebase credentials and configure dedicated admin outside GitHub.
- [ ] Confirm support/privacy policy and user age policy. Complete final Data Safety, App Content, privacy policy and account deletion declarations.
- [ ] Validate live email signup/verification/password reset, Google signup/login, account linking and role isolation; inspect the Admin Hub on a real device.
- [ ] Verify spam/report thresholds, group locks, suspensions, content blocking, and full deletion with test accounts only.
- [ ] Verify asset permissions and third-party references. All 16 preview-only remote series images are blocked in production builds pending permission or licensed substitution. All 254 bundled images reconciled against 161 Commons source records; two additional currency-flagged assets omitted. See REFERENCE_IMAGE_RIGHTS.md.
- [ ] Generate signed AAB and validate package identity, signing and device compatibility; protect keystore, credentials and passwords outside repository.
- [ ] Confirm Play Console account type, testing eligibility, content rating, review access, screenshots, feature graphic, app listing and tester accounts. [Testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465).
- [ ] Obtain explicit owner approval before main consolidation and any submission/public rollout.

## Release-news safeguards
Design-time example articles are hidden for real accounts. Live news ingestion is disabled until the operator enables it and specifies approved HTTPS source hostnames. The production import workflow retains only headline/link and a generic description, with pending review by default and no copied thumbnail. Admin Hub supports review and approval of publisher links; confirm rights before enabling or publishing.
