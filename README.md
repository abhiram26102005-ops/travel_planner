# Wayfarer

Wayfarer is a travel-planning website and Android app. Both use the same activity catalog and itinerary-scoring rules to suggest a day-by-day trip based on destination, trip length, activity budget, travel pace, and interests. Planning works offline in the Android app and requires no account.

## Features

- Responsive travel-planning website, ready to deploy on Vercel
- Personalized activity suggestions for trips of 1–14 days
- Relaxed, balanced, and packed itinerary pacing
- Budget-aware activity ranking with rough USD cost estimates
- Map search links, saved trips, and itinerary sharing
- Shared activity catalog at `web/shared/activities.json`, used by the website and bundled Android app

**Firebase is not configured yet.** Saved trips currently stay in the local browser or on the device; they do not sync between the website and Android app. Firebase authentication and cloud sync can be added after the project details and database rules are available. Activity suggestions use local scoring logic rather than an external generative-AI service. Prices and venue suggestions are illustrative; confirm availability and local details before traveling.

## Run the website locally

From the repository root, serve the `web` directory over HTTP with `python -m http.server 8000 --directory web` and open `http://localhost:8000`. No build step or runtime package dependencies are required.

## Deploy to Vercel

Import this repository into Vercel and use the repository root as the project root. [vercel.json](./vercel.json) publishes the static website from `web`; the Android project and test files are not included in the deployed output. Alternatively, deploy from the repository root with the Vercel CLI:

```powershell
npx.cmd vercel
```

The website's **Get the app** button and `/download` URL always redirect to the APK attached to the latest GitHub release. A GitHub Actions workflow builds a new APK and updates that release whenever Android app code or the shared activity catalog changes. Android updates must still be downloaded and installed manually; this is not an in-app updater.

## Test the shared itinerary planner

Install Node.js 18 or newer and run:

```powershell
node --test
```

## Build

Install JDK 17 or newer and Android SDK Platform 35 / Build Tools 35.0.0, then run:

```powershell
.\gradlew.bat assembleDebug
```

The installable debug APK is written to `app\build\outputs\apk\debug\app-debug.apk`.
