# Wayfarer

Wayfarer is a travel-planning website and Android app. Both require sign-in before the planner or travel journal can be opened. The Android app loads the same Vercel-hosted client as the website, so both share Firebase authentication, live Firestore trip data, and the same planner.

## Features

- Responsive travel-planning website, ready to deploy on Vercel
- Personalized activity suggestions for trips of 1–14 days
- Relaxed, balanced, and packed itinerary pacing
- Budget-aware activity ranking with rough USD cost estimates
- Firebase email/password sign-up, sign-in, and password reset
- Live saved trips with upcoming/past filters, trip dates, completion, reopening, and deletion
- Map search links, itinerary sharing, and import of an earlier browser-saved trip
- Shared activity catalog at `web/public/shared/activities.json`

Trips are stored under `users/{uid}/trips/{tripId}` and the included [Firestore rules](./firestore.rules) restrict access to the signed-in owner. Firebase configuration in the web bundle is public client configuration, not an admin credential. Never put a Firebase service-account key in this repository or Vercel's public environment.

Before cloud sync can work, create the Cloud Firestore database in Firebase project `travel-7e29a`, enable Email/Password under Firebase Authentication, add `travelplanner-amber.vercel.app` to Authentication's authorized domains, and deploy the rules:

```powershell
firebase login
firebase deploy --only firestore:rules --project travel-7e29a
```

Install the Firebase CLI with `npm install --global firebase-tools` if it is not already installed. Vercel redeploys the site from `main`; the Android app wraps that same hosted website, so web features reach both platforms after deployment. Users must sign in with the same account on each. The itinerary builder uses local scoring rules. Discover looks up named places near the requested destination using Wikipedia and filters them by interest. It shows activity ideas from the catalog when no matching places are available. Prices and venue suggestions are illustrative; confirm availability and local details before traveling.

## Run the website locally

From the repository root, run `npm run dev` and open the local address printed by Vite.

## Deploy to Vercel

Import this repository into Vercel and use the repository root as the project root. [vercel.json](./vercel.json) builds the Vite website and publishes `dist`. Alternatively, deploy from the repository root with the Vercel CLI:

```powershell
npx.cmd vercel
```

The website's **Get the app** button and `/download` URL always redirect to the APK attached to the latest GitHub release. A GitHub Actions workflow builds a new APK and updates that release whenever Android app code or the shared activity catalog changes. Android updates must still be downloaded and installed manually; this is not an in-app updater.

## Test and build

Install Node.js 20 or newer. Run the planner and Firestore schema tests:

```powershell
node --test
```

Build the website with `npm run build`.

Install JDK 17 or newer and Android SDK Platform 35 / Build Tools 35.0.0 to build the Android wrapper:

```powershell
.\gradlew.bat assembleDebug
```

The installable debug APK is written to `app\build\outputs\apk\debug\app-debug.apk`.

## E2E and security testing

The Selenium and Appium test suites are under [selenium-tests](./selenium-tests/) and [appium-tests](./appium-tests/). Each includes a 300-case synthetic login-validation matrix; setup instructions are in those folders. Security inventory, findings, dependency notes, workbooks, and the GitHub Actions workflow are documented in [Vulnerability Test Results](./Vulnerability%20Test%20Results/README.md).
