import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Builder, By } from "selenium-webdriver";
import { after, before, describe, it } from "node:test";

const testFile = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(testFile), "../..");
const apkPath = process.env.ANDROID_APP_PATH || path.join(
  repoRoot,
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  "app-debug.apk",
);
const matrix = JSON.parse(await readFile(new URL("../../test-data/login-validation-matrix.json", import.meta.url), "utf8"));
const validationCases = matrix.emailCases.flatMap((email) =>
  matrix.passwordCases.map((password) => ({
    email,
    password,
    expectedValid: email.valid && password.valid,
  })),
);
const appiumPath = (process.env.APPIUM_PATH || "/").replace(/\/+$/, "");
const appiumUrl = `http://${process.env.APPIUM_HOST || "127.0.0.1"}:${Number(process.env.APPIUM_PORT || 4723)}${appiumPath}`;
let driver;

async function appiumCommand(command, body) {
  const sessionId = (await driver.getSession()).getId();
  const response = await fetch(`${appiumUrl}/session/${sessionId}/${command}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Appium ${command} command failed (${response.status}).`);
  return response.json();
}

function find(selector) {
  return driver.findElement(By.css(selector));
}

describe("Wayfarer Android Appium E2E", () => {
  before({ timeout: 100000 }, async () => {
    driver = await new Builder()
      .usingServer(appiumUrl)
      .withCapabilities({
        platformName: "Android",
        "appium:automationName": "UiAutomator2",
        "appium:deviceName": process.env.ANDROID_DEVICE_NAME || "Android Emulator",
        "appium:app": apkPath,
        "appium:appPackage": "com.wayfarer.travelplanner",
        "appium:appActivity": ".MainActivity",
        "appium:autoWebview": true,
        "appium:chromedriverAutodownload": true,
        "appium:newCommandTimeout": 180,
        "appium:noReset": false,
      })
      .build();

    await driver.wait(async () => {
      try {
        const contexts = await appiumCommand("contexts");
        const webview = contexts.value.find((context) => String(context).startsWith("WEBVIEW"));
        if (!webview) return false;
        await appiumCommand("context", { name: webview });
        return await find("#auth-submit").isDisplayed();
      } catch {
        return false;
      }
    }, 60000, "Wayfarer login WebView did not load");

    await driver.wait(async () => {
      try {
        return await find("#auth-submit").isEnabled();
      } catch {
        return false;
      }
    }, 30000, "Firebase sign-in form did not finish loading");

    if (await find("#signed-in-panel").isDisplayed()) {
      throw new Error("Use a fresh, signed-out emulator for this suite; it will not sign out an existing account.");
    }
  });

  after(async () => {
    if (driver) await driver.quit();
  });

  it("APP-SMOKE-01 opens the login screen and blocks planner and trips", async () => {
    assert.equal(await find("#auth-form").isDisplayed(), true);
    assert.equal(await find("#planner-section").isDisplayed(), false);
    assert.equal(await find("#trips-section").isDisplayed(), false);
  });

  it("APP-SMOKE-02 toggles sign-up mode without opening the planner", async () => {
    await find("#auth-mode-toggle").click();
    assert.equal(await find("#auth-title").getText(), "Create your travel account");
    assert.equal(await find("#password").getAttribute("autocomplete"), "new-password");
    assert.equal(await find("#planner-section").isDisplayed(), false);
    await find("#auth-mode-toggle").click();
    assert.equal(await find("#auth-title").getText(), "Sign in to use Wayfarer");
  });

  it("APP-SMOKE-03 shows native required email and password validation", async () => {
    const fieldConstraints = await driver.executeScript(() => {
      const email = document.getElementById("email");
      const password = document.getElementById("password");
      return [email.type, email.required, password.type, password.minLength];
    });
    assert.deepEqual(fieldConstraints, ["email", true, "password", 6]);
    assert.equal(await driver.executeScript(
      "return document.getElementById('auth-form').checkValidity()",
    ), false);
  });

  it("APP-SMOKE-04 empty password reset leaves the user at sign-in", async () => {
    await find("#email").clear();
    await find("#password-reset").click();
    assert.equal(await find("#planner-section").isDisplayed(), false);
    assert.equal(await find("#auth-form").isDisplayed(), true);
  });

  for (const [index, testCase] of validationCases.entries()) {
    const caseId = `APP-LOGIN-${String(index + 1).padStart(3, "0")}`;
    it(`${caseId} validates ${testCase.email.label} with ${testCase.password.label}`, async () => {
      const email = find("#email");
      const password = find("#password");
      await email.clear();
      await password.clear();
      if (testCase.email.value) await email.sendKeys(testCase.email.value);
      if (testCase.password.value) await password.sendKeys(testCase.password.value);

      const formIsValid = await driver.executeScript(
        "return document.getElementById('auth-form').checkValidity()",
      );
      assert.equal(formIsValid, testCase.expectedValid);
      assert.equal(await find("#planner-section").isDisplayed(), false);
    });
  }
});
