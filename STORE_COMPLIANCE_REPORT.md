# PocketAlbum store compliance report

**Status: NOT ready for store submission.** First priority is Google Play (owner's direction). The existing React/Vite + Express/SQLite app is preserved; a separate compliance branch and isolated local preview are used. This report tracks evidence rather than guaranteeing platform approval. Policy references checked December 24, 2026.

Status legend: PASS = verified within stated scope; FAIL = confirmed release blocker; MANUAL = owner, real deployment, platform build or live test needed; N/A = absent from inspected source, reassess if introduced.

## Authentication and administration

| Requirement | Result | Evidence / remaining work |
|---|---|---|
| Real email/password and Google sign-in | PASS (local Google); MANUAL (production/email flows) | Firebase JS/Admin integration in `src/components/SignIn.tsx` and `server/auth.ts`. Firebase console providers enabled; a live Google sign-in created a verified profile and active session in the isolated test database. Real email verification, recovery, and provider linking still need complete live testing. |
| Session protection and ownership | PASS (automated local and mock production checks); MANUAL (production) | HttpOnly Secure SameSite cookies, protected server routes, session/actor/resource checks in `server/auth.ts`, `server/accountAccess.ts`, tests. Local keyless mode uses a short-lived signed-token-backed opaque session; production uses Admin session cookies and revocation checks. Test actual deployed HTTPS/managed credentials and perform an independent security audit. |
| Dedicated admin | PASS (local); MANUAL (production) | Owner's verified Firebase UID selected in private server configuration. `server/ownerAdmin.ts` provisions exact verified identity; other accounts start non-admin. Local DB owner role confirmed. No hardcoded verified UID or private credential in source. Configure the owner UID in the production deployment. |
| Existing database/privacy | MANUAL | Five demo IDs and demo rows in tracked sample SQLite database; removed from source distribution at this milestone. No real-account mappings in sample. Back up any independent local collector database before merge, migrate verified owners explicitly, and verify backup retention and secrets/history. |

## Google Play release requirements

| Requirement | Result | Evidence / action |
|---|---|---|
| Account deletion and associated data inside app and on web | MANUAL | `src/components/AccountDeletion.tsx`, account settings link, `/account-deletion`, `server/accountDeletion.ts`, durable retry worker and external post removal queue. Automated tests delete test fixtures only and verify unaffected collectors. Local keyless preview refuses actual deletion. Verify full deletion against a dedicated non-owner test account using production-like HTTPS Firebase credentials, retry behavior, Facebook Page removals and backup retention. Submit actual working public URL to Play Console. [Google User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311), [account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111). |
| Privacy policy and Data Safety disclosure | FAIL | `PRIVACY_POLICY_DRAFT.md` is a review draft, not a final policy. Need confirmed operator details, hosting/logging, age and retention practices, processor inventory, final accessible in-app/external privacy policy, and Play Console answers reflecting actual release. [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311). |
| UGC moderation | FAIL | Chat reports and moderation in `server/chatReviews.ts`. Added versioned community rules with explicit server-side acceptance before accessing the app or posting, public /community-rules page and settings access. Owner review of rules and final terms required. Full user block and profile/collection/image content reporting not yet implemented; moderation procedures and age screening remain. [UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937). |
| Android App Bundle and target SDK | FAIL | No Android wrapper, Gradle/signing pipeline or AAB in repository. New Play submissions presently need target Android 16/API 36+. [Target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878). |
| 64-bit / 16 KB native memory pages | MANUAL | Verify final AAB and any included native libraries. [Android 16 KB requirements](https://developer.android.com/guide/practices/page-sizes). |
| App distribution architecture | MANUAL | Recommendation for Google Play first: evaluate Trusted Web Activity with hosted HTTPS PocketAlbum application and Digital Asset Links. TWA uses browser rendering/origin rather than an embedded WebView Google login. Preserve full functional collector app, test native photo selection, navigation, offline/error handling, installability and app review policies. Final approach requires production HTTPS hosting, package ID, release-signing fingerprint, icon assets, authenticated OAuth on device. [Android TWA overview](https://developer.android.com/develop/ui/views/layout/webapps/trusted-web-activities). |
| Camera/photo library permissions | MANUAL | Web file inputs already used for coin/profile uploads. Test platform-specific picker/camera behavior, denials, and declarations in final Android package; avoid broad permissions. |
| User-generated coin photo and reference image rights | FAIL / MANUAL | `public/specimens/series/credits.txt` identifies preview-only external reference images. Verify distribution rights or remove unlicensed references from release assets and store screenshots. Preserve user photo functionality. |
| Payments and subscriptions | N/A currently | No Play Billing integration or paid digital subscription flow observed. If monetization is introduced, reassess. |
| Developer account / testing / signing | MANUAL | Owner must confirm Play Console developer account type, identity/device verification, and signing credentials. Eligible new personal accounts need at least 12 testers continuously opted in 14 days before production-access application. [Google testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465). |
| Store listing and reviewer access | MANUAL | Need final AAB, screenshots from real Android build, app description, content rating, audience, data disclosure, deletion and privacy URLs, demo reviewer account and release notes. |
| Release quality | MANUAL | Type checking, web build and automated regression tests run in compliance branch; local Windows sign-in confirmed. Need physical Android/device network interruption, offline, accessibility and upload tests; account deletion test fixtures only. |
| Git consolidation | MANUAL | Compliance branch separate; original PC checkout contains uncommitted design mockups and collection DB. Back up local data, review/merge compatible UI changes and PR into main after release review. No store publication without explicit owner approval. |

## Apple App Store readiness (deferred, not passed)

No native iOS build/signing pipeline or verified Apple Developer account. Sign in with Apple or another qualifying equivalent option is generally required when using Google as a primary login under guideline 4.8, absent an applicable exception. Implement native platform-compatible login and account deletion, privacy manifests/required-reason API review, ratings/permission prompts, TestFlight, iOS minimum functionality, signing and listing. [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/).

## Next steps

1. Choose a persistent HTTPS hosting environment and production/staging configuration (do not upload the local DB or service credentials).
2. Complete UGC safety workflows and terms, image-rights review, and accurate privacy/disclosure preparation.
3. Produce/test the Android package at current policy target level, using authorized release signing and real-device testing.
4. Review all evidence and backup local collector records; prepare PR to consolidate into main. Submit only after owner approval.
