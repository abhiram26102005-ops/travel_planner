# Wayfarer

Wayfarer is an offline-first Android travel-planning MVP. It builds a suggested day-by-day itinerary from a destination, trip length, activity budget, travel pace, and selected interests. Its local ranking logic balances interest matches, estimated activity costs, pace, and variety; it does not call an external AI service or require an API key.

## Features

- Personalized activity suggestions for trips of 1–14 days
- Relaxed, balanced, and packed itinerary pacing
- Budget-aware activity ranking with rough USD cost estimates
- Map search links, on-device saved trip, and itinerary sharing
- No account, network permission, or backend required

Activity ideas and prices are illustrative. Verify venue details, availability, and local prices before traveling.

## Build

Install JDK 17 or newer and Android SDK Platform 35 / Build Tools 35.0.0, then run:

```powershell
.\gradlew.bat assembleDebug
```

The installable debug APK is written to `app\build\outputs\apk\debug\app-debug.apk`.
