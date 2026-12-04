#!/usr/bin/env node
/**
 * Browser smoke test for the patient portal + clinic flows.
 *
 * Runs against a server you already started (default http://localhost:3001) so it
 * never needs the dev server internals. Exits non-zero on the first real failure.
 *
 *   node scripts/e2e-smoke.mjs
 *   BASE=http://192.168.254.100:3001 node scripts/e2e-smoke.mjs
 *
 * Demo accounts come from scripts/seed-demo.ts. Override with env vars if needed.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://localhost:3001";
const PW = process.env.DEMO_PASSWORD ?? "Slimcare2026!";
const PATIENT_PHONE = process.env.DEMO_PATIENT_PHONE ?? "0123456702";
const CLINIC_EMAIL = process.env.DEMO_CLINIC_EMAIL ?? "admin@halo.test";
const ADMIN_EMAIL = process.env.DEMO_ADMIN_EMAIL ?? "admin@slimcare.local";
const CHROME =
  process.env.CHROME_PATH ??
  `${process.env.HOME}/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe`;

const failures = [];
const passes = [];

function check(name, condition, detail = "") {
  if (condition) passes.push(name);
  else failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
}

async function newPage(browser, width = 390, height = 844) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text().slice(0, 160));
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message.slice(0, 160)));
  return { context, page, consoleErrors };
}

async function signIn(page, path, field, value) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.fill(`input[name="${field}"]`, value);
  await page.fill('input[name="password"]', PW);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 15000 });
}

const browser = await chromium.launch({ executablePath: CHROME });
try {
  // --- clinic staff -------------------------------------------------------
  {
    const { context, page } = await newPage(browser, 1280, 900);
    await signIn(page, "/login", "email", CLINIC_EMAIL);
    check("clinic admin signs in", page.url().includes("/c/"), page.url());
    await page.goto(`${BASE}/c/halo-wellness/appointments`, { waitUntil: "networkidle" });
    check("clinic appointments page loads", (await page.locator("h1").count()) > 0);
    await context.close();
  }

  // --- platform admin -----------------------------------------------------
  {
    const { context, page } = await newPage(browser, 1280, 900);
    await signIn(page, "/platform/login", "email", ADMIN_EMAIL);
    check("platform admin signs in", page.url().includes("/platform"), page.url());
    await context.close();
  }

  // --- patient portal -----------------------------------------------------
  {
    const { context, page, consoleErrors } = await newPage(browser);
    await signIn(page, "/portal/login", "phone", PATIENT_PHONE);
    check("patient signs in", page.url().endsWith("/portal"), page.url());
    await page.waitForSelector("h1");
    const greeting = (await page.locator("h1").first().innerText()).toLowerCase();
    check("today shows the patient name", greeting.includes("siti"), greeting);

    const routes = [
      "/portal",
      "/portal/progress", "/portal/check-in", "/portal/history",
      "/portal/plan",
      "/portal/plan/activities",
      "/portal/notifications",
      "/portal/profile",
    ];
    for (const route of routes) {
      const response = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      check(`${route} returns 200`, response?.status() === 200, String(response?.status()));
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      check(`${route} has no horizontal overflow`, overflow <= 0, `${overflow}px`);
    }

    await page.goto(`${BASE}/portal/plan`, { waitUntil: "networkidle" });
    check("calendar grid renders", (await page.locator('a[href*="day="]').count()) >= 28);
    check(
      "plan tabs present",
      (await page.locator('a[href="/portal/plan/activities"]').count()) > 0,
    );

    await page.goto(`${BASE}/portal/plan/activities`, { waitUntil: "networkidle" });
    check(
      "activity library renders",
      (await page.locator('a[href*="/portal/plan/activities/"]').count()) > 0,
    );

    // 360px sanity: the narrowest phone we support
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`${BASE}/portal`, { waitUntil: "networkidle" });
    const narrow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check("today fits 360px", narrow <= 0, `${narrow}px`);

    check("no console errors", consoleErrors.length === 0, consoleErrors.join(" | "));
    await context.close();
  }
} finally {
  await browser.close();
}

for (const name of passes) console.log(`  ok  ${name}`);
for (const name of failures) console.log(`FAIL  ${name}`);
console.log(`\n${passes.length} passed, ${failures.length} failed`);
process.exit(failures.length === 0 ? 0 : 1);
