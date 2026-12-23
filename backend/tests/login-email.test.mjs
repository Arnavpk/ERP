import test from "node:test";
import assert from "node:assert/strict";
import { buildLoginEmail, loginUrl } from "../src/lib/login-email.mjs";

const base = { name: "Asha", email: "asha@example.test", password: "Abc<12&34", officeName: "Pune Office" };

test("the login email carries the email and exact password in both versions", () => {
  const m = buildLoginEmail(base);
  assert.equal(m.subject, "Your login details for Pune Office");
  assert.ok(m.text.includes("asha@example.test") && m.text.includes("Abc<12&34"));
  assert.ok(m.html.includes("asha@example.test") && m.html.includes("Abc&lt;12&amp;34"));
  assert.ok(!m.subject.includes(base.password));
});

test("names can't inject HTML", () => {
  const m = buildLoginEmail({ ...base, name: '<img src=x onerror="a">' });
  assert.ok(!m.html.includes("<img"));
});

test("the sign-in link appears only when APP_URL is a web address", () => {
  assert.equal(loginUrl("https://oms.example.test/"), "https://oms.example.test/login");
  assert.equal(loginUrl(""), null);
  assert.equal(loginUrl("javascript:alert(1)"), null);
  assert.ok(buildLoginEmail({ ...base, appUrl: "https://oms.example.test" }).html.includes('href="https://oms.example.test/login"'));
  assert.ok(!buildLoginEmail(base).html.includes("href"));
});
