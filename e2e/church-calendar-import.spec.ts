import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { calendarCsvTemplate } from "../src/lib/calendar-import/csv";
import { signInAs } from "./support/helpers";

test("staff can download, preview, and confirm an annual calendar import", async ({ browser, page }) => {
  const guest = await page.request.get("/admin/church-calendar/import/template?year=2037", { maxRedirects: 0 });
  expect(guest.status()).toBe(307);
  const setup = await browser.newContext();
  await signInAs(setup, "superAdmin");
  const settings = await setup.newPage();
  await settings.goto("/admin/church-calendar/setup");
  await settings.getByRole("link", { name: "Create a cycle" }).click();
  const createCycle = settings.getByRole("region", { name: "Create a planning cycle" });
  const now = Date.now();
  await createCycle.getByLabel("Cycle name").fill("Spreadsheet import cycle");
  await createCycle.getByLabel("Calendar start").fill("2037-01-01");
  await createCycle.getByLabel("Calendar end").fill("2037-12-31");
  await createCycle.getByLabel(/Planning opens/).fill(new Date(now - 2 * 86400000).toISOString().slice(0, 16));
  await createCycle.getByLabel(/Planning deadline/).fill(new Date(now + 30 * 86400000).toISOString().slice(0, 16));
  await createCycle.getByRole("button", { name: "Create draft cycle" }).click();
  const cycle = settings.getByRole("article").filter({ has: settings.getByRole("heading", { name: "Spreadsheet import cycle", exact: true }) });
  await cycle.getByRole("button", { name: "Open cycle" }).click();
  await expect(cycle.getByRole("button", { name: "Move to review" })).toBeVisible();
  await setup.close();

  await signInAs(page.context(), "admin");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/church-calendar");
  await page.getByRole("link", { name: "Import events" }).click();
  await page.getByLabel("Planning cycle").selectOption({ label: "Spreadsheet import cycle" });
  await expect(page.getByLabel("Planning year")).toHaveValue("2037");
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download CSV template" }).click();
  expect((await downloadEvent).suggestedFilename()).toBe("church-calendar-2037-template.csv");

  const csv = calendarCsvTemplate(2037) + [
    "concert-01,Spreadsheet concert,Music Ministry,2037-08-12,,Yes,,,Offsite,Community theater,,,Public,Private planning note,Welcome to the concert",
    "concert-01,Duplicate concert,Music Ministry,2037-08-12,,Yes,,,Offsite,Community theater,,,Internal",
    "broken-01,Missing date,Music Ministry,,,Yes,,,Online,,,,Internal",
  ].join("\r\n");
  await page.getByLabel("Completed CSV file").setInputFiles({ name: "2037-events.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByRole("heading", { name: "2. Review and confirm" })).toBeFocused();
  await expect(page.getByText("Duplicate of an earlier event in this file.")).toBeVisible();
  await expect(page.getByText(/Enter a start date and/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Community food drive" })).toHaveCount(0);
  await page.getByRole("button", { name: "Rows to check" }).click();
  await expect(page.getByRole("heading", { name: "Spreadsheet concert" })).toBeHidden();
  await page.getByRole("button", { name: "All rows" }).click();
  await expect(page.getByRole("heading", { name: "Spreadsheet concert" })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole("button", { name: "Import 1 event", exact: true }).click();
  await expect(page.getByText(/Import complete.*Spreadsheet import cycle/)).toBeVisible();
  await expect(page.getByRole("link", { name: "View submitted dates", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Review calendar plans" }).click();
  await expect(page.getByText(/Spreadsheet concert · CAL-/)).toBeVisible();
});
