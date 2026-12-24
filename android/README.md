# PocketAlbum Android (TWA)
The Android wrapper launches the deployed PocketAlbum origin in a Trusted Web Activity using Android Browser Helper 2.8.0. No embedded WebView or native authentication secrets. Consult the main `PLAY_STORE_RELEASE_PLAN.md`; hosting has been deferred, so this is a scaffold until origin and signing are approved.

## Prerequisites
Android Studio / JDK 17+, Android SDK 36, minimum supported Android 7/API 24, and Gradle 8.13 (AGP 8.13.2). Configure your local SDK through Android Studio or `ANDROID_HOME`. The debug APK and debug App Bundle have been compiled with Android SDK 36 and JDK 17; Android lint reported 0 errors and 1 pinned Gradle-version warning; its package, target SDK and signature were inspected. The debug package suffix is `.preview` to avoid replacing a real installation. Its default `pocketalbum.invalid` address is deliberately non-resolving and cannot be a working app.

## Debug compilation
Use the checked-in Gradle wrapper (8.13 with verified distribution SHA-256); on Windows substitute gradlew.bat for ./gradlew. Debug APK and bundle artifacts contain a deliberately invalid placeholder origin and must never be uploaded to Play.

```sh
./gradlew :app:assembleDebug
```

For actual device testing, pass the approved staging HTTPS origin with `-PpocketAlbumOrigin=https://your-approved-host` and configure a matching debug signing association. Do not disable origin verification.

## Signed release
1. Choose and approve the permanent package ID once, before Play registration. Proposed: `com.ramonallc.pocketalbum`.
2. Enable Play App Signing in Play Console. Manage the authorized upload keystore privately; do not store it or passwords in GitHub. Use a secret manager or secure local environment to set `POCKETALBUM_UPLOAD_KEYSTORE`, `POCKETALBUM_UPLOAD_ALIAS`, `POCKETALBUM_UPLOAD_STORE_PASSWORD`, and `POCKETALBUM_UPLOAD_KEY_PASSWORD`. Do not print them or log them during build.
3. Run `./gradlew :app:bundleRelease -PpocketAlbumOrigin=https://your-approved-host -PpocketAlbumPackage=com.ramonallc.pocketalbum`. Missing origin, package, or private signing settings cause release validation to fail. Check target SDK, signing, and merged permissions.
4. Configure deployed server env `POCKETALBUM_ANDROID_PACKAGE` and `POCKETALBUM_ANDROID_SHA256` with the public SHA-256 fingerprint(s) for the actual Play app signing certificate. The HTTPS domain must serve `/.well-known/assetlinks.json` (JSON, no redirect or login). Confirm the app and website trust each other using the actual Play-distributed signed build.
5. Test the whole app on Android, including OAuth, uploads, navigation, privacy, moderation, account deletion and offline/error handling. Submit only after approval.

References: [Android Browser Helper](https://github.com/GoogleChrome/android-browser-helper), [TWA](https://developer.android.com/develop/ui/views/layout/webapps/trusted-web-activities), [Digital Asset Links](https://developers.google.com/digital-asset-links/v1/getting-started).
