# Selenium web E2E tests

These tests verify the signed-out login gate and browser-native email/password validation. They use synthetic inputs only and never submit credentials to Firebase.

## Run locally

1. Start the frontend from the repository root:

   ```powershell
   npm run dev -- --host 127.0.0.1 --port 4173
   ```

2. In another terminal:

   ```powershell
   cd selenium-tests
   npm install
   npm test
   ```

The test runner expects Chrome and Selenium Manager's matching ChromeDriver support. Set `WAYFARER_TEST_URL` to an authorized local/staging frontend URL to override the default. Do not point automated test runs at a live user account.

The suite expands the shared 25-email by 12-password matrix into 300 validation cases, plus four login-gate smoke tests. It checks `form.checkValidity()` and does not click the credential submit button.
