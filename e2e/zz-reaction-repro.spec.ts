import { test, expect } from "@playwright/test";
import fs from "node:fs";

// Scratch repro — reaction remove→re-add cycle on a real feed card.
const fixtures = JSON.parse(
  fs.readFileSync("e2e/.fixtures.json", "utf8"),
);

test("reaction remove→re-add cycle", async ({ page }) => {
  await page.addInitScript((token) => {
    window.localStorage.setItem("loop_neara.access_token", token);
  }, fixtures.shopper2.token);

  await page.goto("/");
  const btn = page.locator('button[aria-label="React"], button[aria-label="Change reaction"]').first();
  await btn.waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500); // let viewer-state batch resolve

  const state = async (label: string) => {
    const pressed = await btn.getAttribute("aria-pressed");
    const text = await btn.innerText();
    console.log(`[${label}] pressed=${pressed} label=${JSON.stringify(text)}`);
  };

  await state("initial");

  // 1. open picker + add LOVE
  await btn.click();
  await page.locator('button[title="Love"]').click();
  await page.waitForTimeout(800);
  await state("after add LOVE");

  // 2. open picker + tap LOVE again → remove
  await btn.click();
  await page.locator('button[title="Love"]').click();
  await page.waitForTimeout(800);
  await state("after remove LOVE");

  // 3. open picker + add LOVE again → THE BUG
  await btn.click();
  const loveBtn = page.locator('button[title="Love"]');
  await loveBtn.waitFor({ timeout: 3000 }).catch(() => console.log("[bug] picker did not open on 3rd tap"));
  await loveBtn.click().catch((e) => console.log("[bug] LOVE click failed:", String(e).slice(0, 120)));
  await page.waitForTimeout(800);
  await state("after re-add LOVE");

  // 4. switch to FIRE
  await btn.click();
  await page.locator('button[title="Fire"]').click();
  await page.waitForTimeout(800);
  await state("after switch FIRE");

  // cleanup — remove whatever is set
  await btn.click();
  const sel = page.locator('button[title="Fire"]');
  if (await sel.isVisible().catch(() => false)) {
    await sel.click();
    await page.waitForTimeout(500);
  }
  await state("cleanup");
});
