# PocketAlbum deployment handoff for Devin

Google Cloud hosting and Play Console are owner-side tasks. This handoff is preparation only: no resources, billing, store listing or release have been activated. Use a **staging** deployment first. Do not expose an unreviewed branch as a public production service.

## 1. Google Cloud setup (your existing PocketAlbum project)

- Select project **pocketalbum-c4359**, not the unrelated Google AI project. Link the billing account you selected.
- For the existing Express + SQLite app, use a single Compute Engine VM with a persistent disk. Do not use an ephemeral Cloud Run filesystem as the permanent SQLite database or run multiple app writers. A small VM is adequate for starting tests; monitor instance sizing, disk growth, CPU/memory, traffic and spend. Use budget **alerts** (not a hard spending cap).
- Create a new user-managed service account specifically for the app, grant only Firebase Authentication Admin (`roles/firebaseauth.admin`) on the intended Firebase project for the session and deletion APIs, and attach that account to the VM with the recommended cloud-platform scope. No Owner/Editor or unrelated privileges; do not create a downloadable service account JSON key. See [VM service account setup](https://docs.cloud.google.com/compute/docs/access/create-enable-service-accounts-for-instances), [Firebase Auth IAM permissions](https://docs.cloud.google.com/iam/docs/roles-permissions/firebaseauth), and [Firebase Admin setup](https://firebase.google.com/docs/admin/setup).
- Use a supported Linux VM with secure OS updates. Restrict inbound traffic to 80/443 and protected administrative SSH (prefer OS Login/IAP or the IP restriction appropriate to your environment). Never expose port 3000, SSH credentials, the SQLite database or a local developer preview to the internet.
- Set a permanent domain or staging subdomain that you control, point DNS to the VM and configure HTTPS, for example via Caddy's documented automatic HTTPS process. The Express process should listen on loopback behind the reverse proxy.

## 2. Install the reviewed release source

Use the finalized commit from [draft PR #2](https://github.com/RamonaLLC/PocketAlbum/pull/2) after review, eventually approved and merged to `main`. Preserve the original local database and all uncommitted work; do not transfer the demo database to the new server.

Install current supported Node.js 24 LTS and npm on the VM. As the deployment operator, clone the authorized repository (if private, use a scoped read-only repository deployment credential, not a token in the URL). Build from the reviewed commit:

```sh
# Run in the reviewed checkout, not in the original PC project.
npm ci
npm run lint
node --import tsx --test tests/*.test.mjs
npm run build
```

Place the built/reviewed checkout at `/opt/pocketalbum`, readable by a dedicated unprivileged system account named `pocketalbum`. Keep code read-only to that service account. Adjust paths if you choose another install location. Use the provided `deploy/pocketalbum.service` as the systemd unit, the `deploy/Caddyfile.example` as your reverse-proxy starting point, and `deploy/pocketalbum.env.example` as the environment template. The examples deliberately contain no real credentials.

### Private deployment variables

Create `/etc/pocketalbum/pocketalbum.env` as root, mode 0600. Complete the fields from your actual Firebase Web app (Project settings → Web app config). Its web config is public client configuration, not a server admin credential. `POCKETALBUM_PUBLIC_ORIGIN` must be the exact HTTPS origin, without a trailing slash. `POCKETALBUM_DB_PATH` must be an absolute, persistent path such as `/var/lib/pocketalbum/pocketalbum.sqlite3`. Start from a fresh staging database. `POCKETALBUM_BIND_HOST=127.0.0.1` keeps the app behind the proxy.

- Configure `POCKETALBUM_OWNER_FIREBASE_UID` using the UID from the verified existing administrator in Firebase Authentication → Users. Do not type the email in place of that UID. It is server-only; do not put it in GitHub.
- The existing Firebase project already had email/password and Google enabled during preparation. Verify them and authorize the exact new HTTPS hostname under Authentication → Settings → Authorized domains. [Firebase authentication domain guidance](https://firebase.google.com/docs/auth/faq-and-troubleshooting).
- Leave `POCKETALBUM_AUTH_MODE` unset in production (preview and local keyless modes must not be used).
- Leave news ingestion off until you have approved publisher/feed rights. If you later enable it, specify exact approved HTTPS source hostnames in `POCKETALBUM_APPROVED_NEWS_HOSTS`. Imported headlines and links require admin approval by default; preview-only excerpts and thumbnails are not republished automatically.
- Keep optional Facebook publication disconnected/paused until permissions, rights, opt-in and deletion obligations are tested.
- Leave Play Android association and privacy approval fields blank/false until completing the corresponding review below.

### Start app and proxy

Before starting, run the static config check with the environment values loaded, e.g. `sudo /usr/bin/env node --env-file=/etc/pocketalbum/pocketalbum.env /opt/pocketalbum/scripts/check-production-config.mjs`. This only verifies configuration shape and does not print values or contact Google. When ready to launch, append `--release` to additionally confirm approved privacy text and signing metadata. Follow the separate live test checklist.

Install the reviewed `pocketalbum.service` to `/etc/systemd/system/pocketalbum.service`. Configure Caddy with your real hostname and ensure DNS/certificate issuance succeeds. Then run:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now pocketalbum.service
sudo systemctl status pocketalbum.service
curl -f https://YOUR-ACTUAL-STAGING-HOST/api/health
```

Expected health response is status ok. An anonymous request to `/api/users` or `/api/admin/hub/accounts` must return 401, not disclose account information. Test directly through HTTPS, not only localhost. Check server logs without printing environment secrets.

## 3. Backups and privacy

The provided `scripts/backup-database.mjs` performs an online SQLite backup, verifies integrity, sets owner-only access, and prunes only its own expired backup files after a successful backup. Review the supplied backup systemd service/timer. It defaults to daily backups and a proposed 30-day retention; adjust to your actual approved practices. Backup service unit examples use `/var/lib/pocketalbum-backups`. Install a separate protected persistent backup destination or encrypted backup storage to protect against loss of the primary disk. Test restoration into an **isolated** database, never overwrite a running production database. Before reopening any restored backup, reconcile deleted Firebase identities and run verified deletion cleanup so erased accounts/content are not resurrected. Cloud disk snapshots and other backup copies must also follow the approved retention schedule.

Review `PRIVACY_POLICY_DRAFT.md` and `deploy/privacy-notice-template.txt`. Replace placeholders with actual host/region, subprocessors, retention, deletion timelines, logs, backup and legal-rights procedures. Ramona LLC, devinjjenkins90@gmail.com, and adults 18+ are already confirmed. Do not set `POCKETALBUM_PRIVACY_APPROVED=true` until the actual policy is reviewed and the described procedures are implemented.

Publish the approved public policy text through `POCKETALBUM_PUBLIC_PRIVACY_NOTICE` (plain text with literal \n line separators if using an environment file). Confirm `https://YOUR-HOST/privacy`, `/community-rules`, `/child-safety`, and `/account-deletion` all open publicly over HTTPS without an installed app. See the store release plan for required policy declarations and safety staffing.

## 4. Live staging test before public launch

Create disposable non-owner test accounts. Test adult eligibility/rules, email signup and verification, password reset, Google login, logout, refresh/revocation, account linking behavior, collection privacy, coin/profile uploads and chat/photos, reporting and blocking, Admin Hub and dedicated owner access. Confirm ordinary accounts receive 403 from admin routes. Test full deletion with a **disposable** account only; verify Firebase identity removal, app data removal, no remaining sessions, and any controlled external posts. Verify retry handling and backups. Review moderator staffing, audit records and the child-safety escalation/reporting process.

## 5. Android release signing and association — your Play Console

The Android source project successfully built a debug APK and debug AAB. **Do not upload those artifacts**: they use a development package suffix and a deliberately unusable placeholder domain. Confirm the permanent application ID in Play Console (proposed `com.ramonallc.pocketalbum`) before preparing a signed release.

Use Android Studio/JDK 17+ and SDK 36 (the Gradle wrapper is included). Create or reuse the authorized upload key outside GitHub; never upload the keystore or password. In a local PowerShell session configure the environment privately, set the final hostname/application ID, and build:

```powershell
# Run from android/ with the legitimate upload key path and alias.
$env:POCKETALBUM_UPLOAD_KEYSTORE = Read-Host 'Private upload keystore path'
$env:POCKETALBUM_UPLOAD_ALIAS = Read-Host 'Upload key alias'
$env:POCKETALBUM_UPLOAD_STORE_PASSWORD = [Net.NetworkCredential]::new('',(Read-Host 'Keystore password' -AsSecureString)).Password
$env:POCKETALBUM_UPLOAD_KEY_PASSWORD = [Net.NetworkCredential]::new('',(Read-Host 'Upload key password' -AsSecureString)).Password
try {
  .\gradlew.bat :app:bundleRelease "-PpocketAlbumOrigin=https://YOUR-ACTUAL-HOST" "-PpocketAlbumPackage=com.ramonallc.pocketalbum"
} finally {
  Remove-Item Env:POCKETALBUM_UPLOAD_STORE_PASSWORD,Env:POCKETALBUM_UPLOAD_KEY_PASSWORD -ErrorAction SilentlyContinue
}
```

If you need a new upload keystore, use Android Studio's key generation or the JDK keytool interactive prompts. Do not pass passwords on a command line. Keep two protected backups of the authorized key.

Enable [Play App Signing](https://developer.android.com/studio/publish/app-signing) and use the SHA-256 fingerprint of the **actual app-signing certificate**, not just the upload certificate. Set `POCKETALBUM_ANDROID_PACKAGE` and `POCKETALBUM_ANDROID_SHA256` in the host environment and restart the app. Check `https://YOUR-HOST/.well-known/assetlinks.json` returns JSON containing the correct package and certificate. Verify via a Play test-track install that the site launches as a trusted full-screen activity and actual Google login, file picking, uploads, and back navigation work on devices. Recheck the final AAB target SDK, signing and compatibility.

Use `PLAY_STORE_RELEASE_PLAN.md` for draft store metadata, policy links, requirements and testing. Hosting and Play Console remain yours; no public store submission is authorized by these instructions.
