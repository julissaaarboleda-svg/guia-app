# Guía on iPhone, iPad and Android

The App Store and Google Play apps are a thin wrapper (Capacitor) around the live
site, guiaapp.netlify.app. Anything pushed to the website reaches the apps right
away. A new app build is only needed for native changes (icon, permissions,
widgets, notifications).

- Bundle ID / application ID: `com.julissaa.guia` (permanent once published)
- Name on the Home Screen: Guía
- iPhone and iPad, iOS 16 or later
- Icon and launch screen sources live in `assets/`

## One-time setup on the Mac

1. Install **Xcode** from the Mac App Store, open it once and let it finish installing.
2. Install **Node.js 24 or later** (LTS) from nodejs.org.
3. In GitHub Desktop, pull the latest `guia-app`, then Repository → Open in Terminal.
4. Run `npm install`

## Try it on your iPhone

1. Plug the iPhone into the Mac.
2. In Terminal, run `npm run app:ios` (builds, syncs and opens Xcode).
3. In Xcode: click **App** in the left column → **Signing & Capabilities** →
   Team: pick your Apple ID (or Julissa Arboleda LLC once enrolled).
4. At the top, choose your iPhone as the device, then press ▶ (Run).
5. First time only, on the iPhone: Settings → General → VPN & Device Management →
   trust your developer profile, and turn on Developer Mode if asked.

## Send a build to TestFlight (after the developer account is approved)

1. In Xcode, device menu at the top: **Any iOS Device**.
2. Product → **Archive**. When it finishes, the Organizer opens.
3. **Distribute App** → **App Store Connect** → Upload.
4. In App Store Connect → TestFlight, the build appears after processing (10–30 min).
   Add it to the testers group; outside testers need Apple's beta review first.
5. Before each new upload, raise the build number in Xcode
   (App → General → Build), e.g. 1 → 2.

## Android

1. Install **Android Studio** from developer.android.com.
2. Run `npm run app:android`, then press ▶ with an Android phone plugged in
   (USB debugging on) or an emulator.
3. For Google Play: Build → Generate Signed App Bundle → upload the `.aab` to
   Play Console → Testing → Closed testing. Keep the signing key safe: it's needed
   for every future update.

## Still to do in the app

- Native notifications (web push doesn't run inside the app wrapper)
- Widgets: Today and the quick-capture mic (Swift for iPhone, separate code for Android)
- If Netlify Identity has Google sign-in turned on, Google blocks it inside apps; email sign-in works
