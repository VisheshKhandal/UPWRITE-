import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createStudioFixture, studioPassword } from "./fixtures/studioTickets.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.STUDIO_PLAYWRIGHT_MODULE || "playwright");
const client = fileURLToPath(new URL("../../client/", import.meta.url));
const portPicker = createServer().listen(0, "127.0.0.1");
await once(portPicker, "listening");
const { port } = portPicker.address();
await new Promise((resolve) => portPicker.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const fixture = await createStudioFixture({ clientOrigin: origin, queueSize: 23 });

const vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
  cwd: client, windowsHide: true, env: { ...process.env, VITE_API_URL: fixture.url }
});
let viteLog = "";
const captureViteLog = (chunk) => { viteLog = (viteLog + chunk).slice(-2500); };
vite.stderr.on("data", captureViteLog);
vite.stdout.on("data", captureViteLog);

async function waitForClient() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await fetch(origin, { signal: AbortSignal.timeout(500) })).ok) return;
    } catch {
      // Vite is still opening its loopback listener.
    }
    if (vite.exitCode !== null) break;
    await delay(500);
  }
  throw new Error(`Vite did not start: ${viteLog}`);
}

const waitPath = (page, path) => page.waitForURL((url) => url.pathname === path, { waitUntil: "commit" });
const waitCount = (page, selector, count) => page.waitForFunction(
  ({ selector, count }) => document.querySelectorAll(selector).length === count, { selector, count }
);
const log = (message) => console.log(`PASS ${message}`);
const openProtectedPage = async (page, pathname, username) => {
  await page.goto(origin + pathname, { waitUntil: "commit", timeout: 60000 });
  await waitPath(page, "/login");
  await page.getByLabel("Email or username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(studioPassword);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
};

let browser;
let diagnosticPage;
const errors = [];
try {
  await waitForClient();
  browser = await chromium.launch({ executablePath: process.env.STUDIO_CHROMIUM_PATH || undefined, headless: true });
  const isolatedContext = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/, (route) => route.abort());
    context.on("page", (page) => {
      diagnosticPage = page;
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 500 && response.url().startsWith(origin)) {
          errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
        }
      });
    });
    return context;
  };
  const regularContext = await isolatedContext();
  const regular = await regularContext.newPage();
  regular.setDefaultTimeout(60000);
  await openProtectedPage(regular, "/admin/tickets", "ticket_reader");
  await regular.getByRole("heading", { name: "Administrator access required" }).waitFor();
  assert.equal(await regular.getByRole("link", { name: "All tickets", exact: true }).count(), 0);
  await regularContext.close();
  log("Direct routes require sign-in and reject an ordinary user");

  const context = await isolatedContext();
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const runtimeErrors = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  const originalPath = `/admin/inbox/${fixture.source.id}`;
  await openProtectedPage(page, originalPath, "ticket_admin");
  await waitPath(page, originalPath);
  await page.getByRole("heading", { name: "Workspace export [QA]" }).waitFor();
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/admin/tickets/view/"), { waitUntil: "commit" });
  const ticketPath = new URL(page.url()).pathname;
  await page.getByRole("heading", { name: "Workspace export [QA]" }).waitFor();
  const selectAndWait = async (label, value, action) => {
    const call = page.waitForResponse((request) => request.url().endsWith("/" + action) && request.request().method() === "PATCH");
    await page.getByLabel(label, { exact: true }).selectOption(value);
    assert.equal((await call).status(), 200);
    await page.waitForFunction(({ label, value }) => {
      const field = [...document.querySelectorAll(".ticket-properties label")].find((item) => item.firstElementChild?.textContent === label)?.querySelector("select");
      return field?.value === value && !field.disabled;
    }, { label, value });
  };
  await selectAndWait("Status", "in_progress", "status");

  await page.route("**/api/v1/admin/tickets/*/priority", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    await route.fulfill({
      status: 409, contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true" },
      body: JSON.stringify({ success: false, message: "This ticket changed. Refresh it and try again." })
    });
  }, { times: 2 });
  await page.getByLabel("Priority", { exact: true }).selectOption("urgent");
  await page.getByRole("alert").filter({ hasText: "This ticket changed" }).waitFor();
  assert.equal(await page.getByLabel("Priority", { exact: true }).inputValue(), "normal");
  await page.unroute("**/api/v1/admin/tickets/*/priority");
  await selectAndWait("Priority", "high", "priority");
  await selectAndWait("Assigned administrator", fixture.agent.id, "assignment");
  log("Inbox conversion, lifecycle controls, optimistic rollback and administrator assignment");

  const thread = page.getByRole("tabpanel");
  await thread.getByText("Workspace export [QA]", { exact: true }).click();
  await thread.getByText("Plain text <img src=https://example.test/never-load>", { exact: true }).waitFor();
  assert.equal(await thread.locator(".studio-letter-body img").count(), 0);
  await page.getByRole("button", { name: "Link Follow-up with a different subject" }).click();
  await page.getByText("Email linked", { exact: true }).waitFor();
  await page.getByRole("tab", { name: "Conversation" }).focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Private notes" }).getAttribute("aria-selected"), "true");
  const note = "Browser-only synthetic investigation";
  await page.getByLabel("Private investigation note").fill(note);
  await page.getByRole("button", { name: "Add private note" }).click();
  await thread.getByText(note, { exact: true }).waitFor();
  await page.getByRole("tab", { name: "Activity" }).click();
  await thread.getByText("Added a private note", { exact: true }).waitFor();
  assert.equal(await thread.getByText(note, { exact: true }).count(), 0);
  assert.equal(await page.evaluate((value) => JSON.stringify(localStorage).includes(value) || JSON.stringify(sessionStorage).includes(value), note), false);
  await page.getByRole("link", { name: "Original email", exact: true }).click();
  await page.getByRole("link", { name: /Open ticket UW-/ }).click();
  await waitPath(page, ticketPath);
  log("Conversation review and linking, inert email text, private notes, audit history, and two-way navigation");

  await page.getByRole("link", { name: "All tickets", exact: true }).click();
  await waitCount(page, ".ticket-results li", 20);
  await page.getByRole("button", { name: "Next ticket page" }).click();
  await waitCount(page, ".ticket-results li", 4);
  await page.getByRole("searchbox", { name: "Search tickets" }).fill("[QA]");
  await waitCount(page, ".ticket-results li", 1);
  assert.equal(new URL(page.url()).searchParams.has("search"), false);
  await page.getByLabel("Filter priority").selectOption("low");
  await page.getByText("No matching tickets", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("link", { name: "In-progress tickets", exact: true }).click();
  await waitCount(page, ".ticket-results li", 1);
  await page.locator(".ticket-results li a").first().click();
  await waitPath(page, ticketPath);
  await page.getByRole("link", { name: "Back to tickets" }).click();
  await waitPath(page, "/admin/tickets/status/in_progress");
  await page.locator(".ticket-results li a").first().click();
  log("Real search, filtering, pagination and queue context");

  await page.waitForFunction(() => document.documentElement.dataset.accent === "violet");
  const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent-primary").trim());
  const lightAccent = await accent();
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await page.waitForFunction(() => document.documentElement.classList.contains("dark") && document.documentElement.dataset.motion === "reduced");
  assert.notEqual(await accent(), lightAccent);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), "violet");
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(await page.getByLabel("Assigned administrator").isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  }
  await page.getByRole("button", { name: "Open Studio navigation" }).click();
  await page.getByRole("link", { name: "All tickets", exact: true }).click();
  await page.getByRole("heading", { name: "All tickets" }).waitFor();
  await page.locator(".ticket-results li a").first().click();
  await waitPath(page, ticketPath);
  log("Desktop, tablet and mobile layouts, keyboard tabs, violet accent, dark theme and reduced motion");

  const logout = await page.request.post(`${fixture.url}/auth/logout`);
  assert.equal(logout.status(), 200);
  await page.getByRole("button", { name: "Refresh ticket", exact: true }).click();
  await waitPath(page, "/login");
  await page.waitForFunction(async () => {
    const { store } = await import("/src/app/store.ts");
    const { queries, mutations } = store.getState().studioApi;
    return !Object.keys(queries).length && !Object.keys(mutations).length;
  });
  assert.deepEqual(runtimeErrors, []);
  log("Revoked session redirects to login and clears the private Studio cache");
} catch (error) {
  console.error(viteLog);
  if (diagnosticPage) {
    console.error(JSON.stringify({
      path: new URL(diagnosticPage.url()).pathname,
      document: await diagnosticPage.locator("body").innerText({ timeout: 1500 }).then(
        (value) => value.slice(0, 180),
        () => ""
      ),
      errors: errors.slice(0, 10)
    }));
  }
  throw error;
} finally {
  await browser?.close();
  vite.kill();
  await fixture.disconnect();
}
