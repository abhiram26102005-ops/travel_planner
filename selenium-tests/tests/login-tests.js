import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Builder, By } from "selenium-webdriver";
import { after, before, describe, it } from "node:test";

const baseUrl = process.env.WAYFARER_TEST_URL || "http://127.0.0.1:4173";
const matrix = JSON.parse(await readFile(new URL("../../test-data/login-validation-matrix.json", import.meta.url), "utf8"));
const validationCases = matrix.emailCases.flatMap((email) =>
  matrix.passwordCases.map((password) => ({
    email,
    password,
    expectedValid: email.valid && password.valid,
  })),
);

let driver;

describe("Wayfarer web login E2E", function () {
  before({ timeout: 60000 }, async function () {
    driver = await new Builder().forBrowser("chrome").build();
    await driver.manage().setTimeouts({ implicit: 0, pageLoad: 30000, script: 10000 });
    await driver.get(baseUrl);
    await driver.wait(async () => {
      try {
        return await driver.findElement(By.id("auth-submit")).isEnabled();
      } catch {
        return false;
      }
    }, 30000, "Firebase sign-in form did not finish loading");
  });

  after(async function () {
    if (driver) await driver.quit();
  });

  it("WEB-SMOKE-01 shows the login page and hides the planner before authentication", async function () {
    assert.match(await driver.getTitle(), /Wayfarer/);
    assert.equal(await driver.findElement(By.id("auth-form")).isDisplayed(), true);
    assert.equal(await driver.findElement(By.id("planner-section")).isDisplayed(), false);
    assert.equal(await driver.findElement(By.id("trips-section")).isDisplayed(), false);
  });

  it("WEB-SMOKE-02 switches between sign-in and account creation without opening the planner", async function () {
    const toggle = driver.findElement(By.id("auth-mode-toggle"));
    await toggle.click();
    assert.equal(await driver.findElement(By.id("auth-title")).getText(), "Create your travel account");
    assert.equal(await driver.findElement(By.id("password")).getAttribute("autocomplete"), "new-password");
    assert.equal(await driver.findElement(By.id("planner-section")).isDisplayed(), false);
    await toggle.click();
    assert.equal(await driver.findElement(By.id("auth-title")).getText(), "Sign in to use Wayfarer");
  });

  it("WEB-SMOKE-03 uses required email and password fields without submitting credentials", async function () {
    const email = driver.findElement(By.id("email"));
    const password = driver.findElement(By.id("password"));
    const fieldConstraints = await driver.executeScript(
      "return [arguments[0].type, arguments[0].required, arguments[1].type, arguments[1].minLength]",
      email,
      password,
    );
    assert.deepEqual(fieldConstraints, ["email", true, "password", 6]);
    assert.equal(await driver.executeScript("return document.getElementById('auth-form').checkValidity()"), false);
  });

  it("WEB-SMOKE-04 password reset with an empty email stays on the login screen", async function () {
    await driver.findElement(By.id("email")).clear();
    await driver.findElement(By.id("password-reset")).click();
    assert.equal(await driver.executeScript("return document.activeElement.id"), "email");
    assert.equal(await driver.findElement(By.id("planner-section")).isDisplayed(), false);
  });

  for (const [index, testCase] of validationCases.entries()) {
    const caseId = `WEB-LOGIN-${String(index + 1).padStart(3, "0")}`;
    it(`${caseId} validates ${testCase.email.label} with ${testCase.password.label}`, async function () {
      const email = driver.findElement(By.id("email"));
      const password = driver.findElement(By.id("password"));
      await email.clear();
      await password.clear();
      if (testCase.email.value) await email.sendKeys(testCase.email.value);
      if (testCase.password.value) await password.sendKeys(testCase.password.value);

      const formIsValid = await driver.executeScript(
        "return document.getElementById('auth-form').checkValidity()",
      );
      assert.equal(formIsValid, testCase.expectedValid);
      assert.equal(await driver.findElement(By.id("planner-section")).isDisplayed(), false);
    });
  }
});
