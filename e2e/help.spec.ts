import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { signInAs } from "./support/helpers";

test("visitors can search, filter, and read illustrated help on a phone", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "Help Center" })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search guides" });
  await search.fill("How do I publish an event?");
  await expect(page.getByRole("link", { name: /^Get an event onto the Church Calendar/ })).toBeVisible();
  await page.getByLabel("Topic").selectOption("rooms");
  await expect(page.getByRole("status")).toHaveText("0 guides");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await page.getByLabel("Topic").selectOption("calendar");
  await expect(page.getByRole("status")).toHaveText("2 guides");
  await expect(page.getByRole("link", { name: /^Reserve a room/ })).toHaveCount(0);
  await page.getByRole("link", { name: /^Add the Church Calendar to Google Calendar/ }).click();
  await expect(page.getByRole("heading", { name: "Add the Church Calendar to Google Calendar" })).toBeVisible();
  const image = page.getByRole("img", { name: /^Add to my calendar with/ });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
  const adminArticle = await request.get("/admin/help/approve-and-publish-event", { maxRedirects: 0 });
  expect(adminArticle.status()).toBe(307);
  expect((await request.get("/api/help-images/approve-event")).status()).toBe(404);
});

test("staff only receive guide text and screenshots allowed for their role", async ({ browser }) => {
  const admin = await browser.newContext();
  const superAdmin = await browser.newContext();
  try {
    await signInAs(admin, "admin");
    await signInAs(superAdmin, "superAdmin");
    const page = await admin.newPage();
    await page.goto("/admin");
    await page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link", { name: "Help Center" }).click();
    await expect(page.getByRole("link", { name: /^Approve and publish a church event/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Set up a Church Calendar planning cycle/ })).toHaveCount(0);
    const restricted = await admin.request.get("/admin/help/set-up-planning-cycle");
    expect(await restricted.text()).not.toContain("Save and open the cycle");
    expect((await admin.request.get("/api/help-images/cycle")).status()).toBe(404);
    expect((await admin.request.get("/api/help-images/approve-event")).status()).toBe(200);

    const superPage = await superAdmin.newPage();
    await superPage.goto("/admin/help");
    await superPage.getByLabel("Topic").selectOption("setup");
    await superPage.getByRole("link", { name: /^Set up a Church Calendar planning cycle/ }).click();
    await expect(superPage.getByRole("heading", { name: "Save and open the cycle" })).toBeVisible();
    const imageResponse = await superAdmin.request.get("/api/help-images/cycle");
    expect(imageResponse.status()).toBe(200);
    expect(imageResponse.headers()["cache-control"]).toContain("no-store");
  } finally {
    await admin.close();
    await superAdmin.close();
  }
});
