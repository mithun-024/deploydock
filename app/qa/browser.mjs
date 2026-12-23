import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const url = "http://127.0.0.1:4198",
  dir = mkdtempSync(join(tmpdir(), "deploydock-qa-")),
  out = ".local/phase2-shots";
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ["local/server.js"], {
  env: { ...process.env, PORT: "4198", DEPLOYDOCK_DEMO_DIR: dir },
});
let browser;
try {
  await new Promise((ok, fail) => {
    server.stdout.once("data", ok);
    server.once("exit", () => fail(Error("QA server exited")));
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROME || undefined,
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(16000);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await p.goto(url);
  await expect(p.getByText("Import the trusted test repository"))
    .toBeVisible({ timeout: 3000 })
    .catch(() =>
      expect(
        p.getByText("Import the trusted test repository", { exact: false }),
      ).toBeVisible(),
    );
  await p.screenshot({ path: out + "/empty.png" });
  await btn("＋ Import repository").click();
  await btn("Review configuration →").click();
  await btn("Deploy locally →").click();
  await p.waitForURL("**/#run/*");
  const first = p.url();
  await p.screenshot({ path: out + "/run.png" });
  await btn("Redeploy").waitFor();
  await btn("Simulate failure").click();
  await expect(p.locator(".badge.Failed")).toBeVisible({ timeout: 15000 });
  await expect(p.locator("pre")).toContainText("missing index.html");
  const failed = p.url();
  await btn("Redeploy").click();
  await p.waitForURL((u) => u.href !== failed);
  await btn("Redeploy").waitFor();
  await p.goto(first);
  await p.waitForTimeout(1000);
  p.once("dialog", (d) => d.accept());
  await btn("Roll back to this release").click();
  await p.reload();
  await expect(btn("Roll back to this release")).toHaveCount(0);
  await btn("Projects").last().click();
  for (const [label, width] of [
    ["desktop", 1440],
    ["laptop", 1100],
    ["tablet", 768],
    ["mobile", 390],
  ]) {
    await p.setViewportSize({ width, height: 900 });
    await p.screenshot({ path: out + "/" + label + ".png", fullPage: true });
    if (
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    )
      throw Error("Overflow " + label);
  }
  await p.keyboard.press("Control+k");
  await p.getByLabel("Command search").fill("usage");
  await btn("Usage ↗").click();
  await expect(p.getByText("Local deployments")).toBeVisible();
  console.log(
    "Browser QA passed: import, success, failure, redeploy, rollback, refresh, command palette and four viewport widths.",
  );
} finally {
  await browser?.close();
  server.kill();
}
