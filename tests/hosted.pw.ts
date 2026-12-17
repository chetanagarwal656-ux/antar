import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test("public matrix link, inspect every language, filter, print and reopen offline HTML", async ({
  page,
  context,
}, info) => {
  const response = await page.goto("./?demo=matrix");
  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "Language matrix" }),
  ).toBeVisible();
  await expect(page.locator(".parityTable .cell")).toHaveCount(25);
  await expect(page.locator(".parityTable .changed")).toHaveCount(3);
  await expect(page.locator(".parityTable .missing")).toHaveCount(3);
  await expect(page.locator(".parityTable .added")).toHaveCount(1);
  for (const [label, detail] of [
    ["Hindi A5 Changed", "20/12/2026"],
    ["Marathi A7 Matched", "Combined cosine"],
    ["Gujarati A4 Changed", "20000"],
  ]) {
    await btn(page, label).click();
    await expect(page.getByRole("dialog")).toContainText(detail);
    await page.keyboard.press("Escape");
  }
  await btn(page, "Changed 3").click();
  await expect(page.locator(".parityTable tbody tr")).toHaveCount(3);
  await btn(page, "All clauses").click();
  await page.pdf({
    path: info.outputPath("matrix.pdf"),
    format: "A4",
    margin: { top: "10mm", bottom: "10mm", left: "10mm", right: "10mm" },
  });
  const dl = page.waitForEvent("download");
  await btn(page, "HTML").click();
  const offline = await context.newPage();
  await offline.setContent(fs.readFileSync(await (await dl).path(), "utf8"));
  await expect(offline.locator("table")).toHaveCount(4);
  await expect(offline.locator("body")).toContainText("उत्पन्नाचा दाखला");
  await expect(offline.locator("body")).toContainText("શિષ્યવૃત્તિ");
  await offline.close();
  const js = page.waitForEvent("download");
  await btn(page, "JSON").click();
  const file = JSON.parse(fs.readFileSync(await (await js).path(), "utf8"));
  expect(file.reports.map((d: any) => d.coverage)).toEqual([75, 100, 87.5]);
  expect(file.reports[1].rows[6].targets).toEqual([6, 7]);
  await btn(page, "Open Marathi report").click();
  await expect(page.locator(".clause")).toHaveCount(8);
  await btn(page, "Similarity matrix").click();
  await expect(page.locator(".chosen")).toHaveCount(9);
  await btn(page, "Language matrix").click();
  await expect(page.locator(".parityTable")).toBeVisible();
});

test("phone, add and remove versions, four-language replay and horizontal scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("./");
  await btn(page, "Add version").click();
  await btn(page, "Remove Version 2").click();
  await btn(page, "Try four languages").click();
  await expect(page.locator("textarea")).toHaveCount(4);
  await btn(page, "Open recorded report").click();
  await expect(page.locator(".parityTable")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .locator(".parityTable")
    .evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await btn(page, "Gujarati A4 Changed").click();
  await expect(page.getByRole("dialog")).toContainText("20000");
  await page.keyboard.press("Escape");
  await btn(page, "Edit documents").click();
  await btn(page, "Remove Version 3").click();
  await btn(page, "Open recorded report").click();
  await expect(page.locator(".languages button")).toHaveCount(2);
});

async function live(page: Page) {
  // Keep test credentials out of page context, traces and published JS.
  const secret = process.env.BHARATGEN_API_KEY;
  if (!secret) throw Error("Provide BHARATGEN_API_KEY for the live tests");
  let calls = 0;
  await page.route(
    "https://api-3cf4b59f.bharatgen.com/v1/embeddings",
    async (route) => {
      const req = route.request();
      if (req.method() !== "POST") return route.continue();
      expect(req.headers().authorization).toBe("Bearer placeholder");
      expect(req.postDataJSON().model).toBe("param2-embedding");
      calls++;
      await route.continue({
        headers: { ...req.headers(), authorization: "Bearer " + secret },
      });
    },
  );
  await btn(page, "Connect API key").click();
  await page.getByLabel("BharatGen API key").fill("placeholder");
  await btn(page, "Use key in this tab").click();
  return () => calls;
}

test("live public comparison and cache for repeat runs and edits", async ({
  page,
}) => {
  await page.goto("./");
  const calls = await live(page);
  await btn(page, "Try four languages").click();
  await btn(page, "Compare versions").click();
  await expect(page.locator(".parityTable")).toBeVisible();
  await expect(page.locator(".parity")).not.toContainText("Sample replay");
  await expect(page.locator(".parityTable .changed")).toHaveCount(3);
  await expect(btn(page, "Marathi A7 Matched")).toContainText("×2");
  const initial = calls();
  expect(initial).toBeGreaterThan(0);
  await btn(page, "Edit documents").click();
  await btn(page, "Compare versions").click();
  await expect(page.locator(".parityTable")).toBeVisible();
  expect(calls()).toBe(initial);
  await btn(page, "Edit documents").click();
  const box = page.getByLabel("Comparison text");
  await box.fill((await box.inputValue()).replace("२० दिसंबर", "३१ दिसंबर"));
  await btn(page, "Compare versions").click();
  await expect(btn(page, "Hindi A5 Matched")).toBeVisible();
  expect(calls()).toBe(initial + 1);
  await btn(page, "Edit documents").click();
  await btn(page, "API key connected").click();
  await btn(page, "Disconnect and clear key").click();
  await expect(btn(page, "Connect API key")).toBeVisible();
});

test("public PDF and TXT files, live analysis, HTML escaped, invalid upload", async ({
  page,
  context,
}) => {
  await page.goto("./");
  await live(page);
  const doc = await context.newPage();
  await doc.setContent(
    "<p>Students can borrow 4 books at a time.</p><p>The library is closed on Sundays.</p>",
  );
  const pdf = await doc.pdf();
  await doc.close();
  const upload = page.getByLabel("Upload Reference");
  await upload.setInputFiles({
    name: "bad.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-corrupt"),
  });
  await expect(page.getByRole("alert")).toContainText("could not be opened");
  await upload.setInputFiles({
    name: "notice.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await expect(page.getByLabel("Reference text")).toHaveValue(
    /library is closed/,
  );
  await page
    .getByLabel("Upload Comparison")
    .setInputFiles({
      name: "वाचनालय.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "रविवारी ग्रंथालय बंद असते.\nविद्यार्थी एका वेळी ७ पुस्तके घरी नेऊ शकतात.",
      ),
    });
  await expect(page.getByLabel("Comparison text")).toHaveValue(/ग्रंथालय/);
  await btn(page, "Compare documents").click();
  await expect(page.locator(".clause.changed")).toHaveCount(1);
  await expect(page.locator(".clause.matched")).toHaveCount(1);
  await btn(page, "Edit documents").click();
  await page.getByLabel("Reference text").fill("<script>untrusted()</script>");
  await page.getByLabel("Comparison text").fill("<script>untrusted()</script>");
  await btn(page, "Compare documents").click();
  await expect(page.locator(".clause.matched")).toHaveCount(1);
  const dl = page.waitForEvent("download");
  await btn(page, "HTML").click();
  expect(fs.readFileSync(await (await dl).path(), "utf8")).toContain(
    "&lt;script&gt;untrusted()&lt;/script&gt;",
  );
});
