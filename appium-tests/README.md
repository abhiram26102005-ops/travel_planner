# Appium Android E2E tests

These tests drive the Android WebView app and check its login gate and native form constraints using synthetic inputs only. They do not submit credentials, save trips, or modify Firestore data.

## Requirements

- JDK and Android SDK configured, with an Android emulator or test device.
- A debug APK at `app/build/outputs/apk/debug/app-debug.apk`, or set `ANDROID_APP_PATH`.
- Appium 2 and the UiAutomator2 driver:

  ```powershell
  npm install --global appium
  appium driver install uiautomator2
  appium
  ```

## Run

In another terminal:

```powershell
cd appium-tests
npm install
npm test
```

Set `APPIUM_HOST`, `APPIUM_PORT`, `APPIUM_PATH`, and `ANDROID_DEVICE_NAME` when the server/device differs from the defaults. Use a fresh, signed-out emulator; the suite refuses to sign out an existing account. The 300-case shared email/password matrix plus four gate smoke tests run inside the app's WebView context.
