import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
const errors: string[] = [];
const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const go = async (page: Page) => {
  await btn(page, "Compare documents").click();
  await expect(
    page.getByRole("heading", { name: "Comparison report" }),
  ).toBeVisible();
};
const demo = async (page: Page, index: number) => {
  await btn(page, "Try a sample").click();
  await page.locator(".choice").nth(index).click();
};
const noOverflow = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/", { waitUntil: "networkidle" });
});
test.afterEach(async () => {
  expect(errors).toEqual([]);
});

test("live scholarship, inspect, filter, download, print, revise and recompute", async ({
  page,
}, info) => {
  await demo(page, 0);
  await go(page);
  await expect(page.locator(".clause")).toHaveCount(8);
  await expect(page.locator(".stats")).toContainText("75%");
  await expect(page.locator(".clause.missing")).toHaveCount(2);
  await expect(page.locator(".changes")).toContainText("31/12/2026");
  await expect(page.locator(".changes")).toContainText("20/12/2026");
  await page.locator(".stats .missing").click();
  await expect(page.locator(".clause")).toHaveCount(2);
  await page.locator(".clause summary").first().click();
  await expect(page.getByText(/Closest candidate/).first()).toBeVisible();
  await page.locator(".stats button").first().click();
  await btn(page, "Similarity matrix").click();
  await page.locator("td button").nth(2).click();
  await expect(page.locator(".heat .evidence")).toContainText("A1 ↔ B3");
  await btn(page, "Clauses").click();
  const downloading = page.waitForEvent("download");
  await btn(page, "JSON").click();
  const download = await downloading;
  const result = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
  expect(result.recorded).toBeUndefined();
  expect(result.counts.changed).toEqual(1);
  expect(result.rows.length).toEqual(8);
  await page.pdf({
    path: info.outputPath("report.pdf"),
    format: "A4",
    margin: { top: "10mm", bottom: "10mm", left: "10mm", right: "10mm" },
  });
  await btn(page, "Edit documents").click();
  const input = page.getByRole("textbox", { name: "Comparison text" });
  await input.fill((await input.inputValue()).replace("२० दिसंबर", "३१ दिसंबर"));
  await go(page);
  await expect(page.locator(".clause.changed")).toHaveCount(0);
  await btn(page, "New comparison").click();
  await expect(page.getByRole("textbox")).toHaveCount(0);
});

test("selectable PDF vs UTF-8 text, drag and drop, live Marathi pair", async ({
  page,
  context,
}) => {
  const sample = (await (await page.request.get("/api/config")).json())
    .samples[1];
  const doc = await context.newPage();
  await doc.setContent(
    sample.left
      .split("\n")
      .map((x: string) => "<p>" + x + "</p>")
      .join(""),
  );
  const pdf = await doc.pdf();
  await doc.close();
  await page.getByLabel("Upload Reference").setInputFiles({
    name: "Library.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await expect(page.getByLabel("Reference text")).toHaveValue(
    /library is closed/,
  );
  const drop = await page.evaluateHandle((text) => {
    const data = new DataTransfer();
    data.items.add(new File([text], "notice.txt", { type: "text/plain" }));
    return data;
  }, sample.right);
  await page.locator(".second").dispatchEvent("drop", { dataTransfer: drop });
  await expect(page.getByLabel("Comparison text")).toHaveValue(/ग्रंथालय/);
  await go(page);
  await expect(page.locator(".clause.changed")).toHaveCount(1);
  await expect(page.locator(".clause.added")).toHaveCount(1);
  await expect(page.locator(".clause.matched")).toHaveCount(4);
});
test("mobile, swap and compare, direction changes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await noOverflow(page);
  await demo(page, 2);
  await btn(page, "Swap documents").click();
  await expect(page.getByLabel("Reference text")).toHaveValue(/Teams/);
  await go(page);
  await expect(page.locator(".clause.changed")).toHaveCount(2);
  await expect(page.locator(".clause.added")).toHaveCount(1);
  await noOverflow(page);
  await btn(page, "Similarity matrix").click();
  await noOverflow(page);
});
test("paste unequal inputs, reject bad files, retry after an API failure", async ({
  page,
}) => {
  await btn(page, "How it works").click();
  await page.keyboard.press("Escape");
  await btn(page, "Compare documents").click();
  await expect(page.getByRole("alert")).toHaveCount(2);
  await page.getByLabel("Upload Reference").setInputFiles({
    name: "broken.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-damaged"),
  });
  await expect(page.getByText(/could not be opened/)).toBeVisible();
  await page.getByRole("button", { name: "Paste text" }).first().click();
  await page.getByRole("button", { name: "Paste text" }).last().click();
  await page
    .getByLabel("Reference text")
    .fill("Students can borrow 4 books at a time.");
  await page
    .getByLabel("Comparison text")
    .fill("विद्यार्थी एका वेळी ४ पुस्तके घरी नेऊ शकतात.");
  await page.route(
    "**/api/compare",
    (route) =>
      route.fulfill({ status: 503, json: { detail: "Please retry." } }),
    { times: 1 },
  );
  await btn(page, "Compare documents").click();
  await expect(page.getByRole("alert")).toContainText("Please retry.");
  await go(page);
  await expect(page.locator(".clause.matched")).toHaveCount(1);
});
test("a keyless demo is labelled and only replays unmodified inputs", async ({
  page,
}) => {
  await page.route("**/api/config", async (route) => {
    const data = await (await route.fetch()).json();
    await route.fulfill({ json: { ...data, configured: false } });
  });
  await page.reload({ waitUntil: "networkidle" });
  await demo(page, 0);
  await btn(page, "Open recorded report").click();
  await expect(page.getByText(/Sample replay/)).toBeVisible();
  await expect(page.locator(".clause.missing")).toHaveCount(2);
  await btn(page, "Edit documents").click();
  await page.getByLabel("Reference text").fill("Changed the source");
  await expect(btn(page, "Compare documents")).toBeDisabled();
  const response = await page.request.post("/api/recorded", {
    data: { left: "abc", right: "xyz" },
  });
  expect(response.status()).toBe(422);
});

test("local live matrix, filter across versions, inspect two-to-one evidence", async ({
  page,
}) => {
  await btn(page, "Try four languages").click();
  await btn(page, "Compare versions").click();
  await expect(page.locator(".parityTable")).toBeVisible();
  await expect(page.locator(".parity")).not.toContainText("Sample replay");
  await expect(page.locator(".cell")).toHaveCount(25);
  await btn(page, "Missing 3").click();
  await expect(page.locator(".parityTable tbody tr")).toHaveCount(2);
  await btn(page, "All clauses").click();
  await btn(page, "Marathi A7 Matched").click();
  await expect(page.getByRole("dialog")).toContainText("उत्पन्नाचा दाखला");
  await btn(page, "Open full report").click();
  await expect(page.locator(".clause")).toHaveCount(8);
  await btn(page, "Language matrix").click();
  await expect(page.locator(".cell.added")).toHaveCount(1);
});
