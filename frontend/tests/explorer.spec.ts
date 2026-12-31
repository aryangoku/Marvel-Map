import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("18 in view")).toBeAttached();
  await expect(
    page.locator(".force-graph-container canvas").first(),
  ).toBeVisible();
});

test("live search, expansion, evidence and reset", async ({ page }) => {
  const input = page.getByRole("searchbox");
  await input.fill("Yinsen");
  await page.locator(".results button").first().click();
  await expect(page.getByRole("heading", { name: "Ho Yinsen" })).toBeVisible();
  await page.getByRole("button", { name: "Evidence" }).click();
  await expect(page.locator("article a").first()).toHaveAttribute(
    "href",
    /^https:\/\//,
  );
  await page.getByRole("button", { name: /Connections/ }).click();
  await page
    .locator(".connection")
    .filter({ hasText: "Cave armor" })
    .first()
    .click();
  await expect(page.locator("h1")).toHaveText("Cave armor");
  await page.getByTitle("Reset graph").click();
  await expect(page.locator("h1")).toHaveText("Tony Stark");
});

test("filters, graph modes, labels and camera", async ({ page }) => {
  await page.getByRole("button", { name: "Full graph" }).click();
  await expect(page.getByText("52 in view")).toBeVisible();
  await page.getByRole("checkbox", { name: /Event/ }).click();
  await expect(page.getByText("43 in view")).toBeVisible();
  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).not.toBeChecked();
  await page.getByTitle("Collapse filters").click();
  await page.getByTitle("Collapse details").click();
  await expect(page.getByTitle("Open details")).toBeVisible();
  await page.waitForTimeout(500);
  const before = await page.locator(".controls span").innerText();
  await page.getByTitle("Zoom in").click();
  await expect(page.locator(".controls span")).not.toHaveText(before);
  await page.getByTitle("Fit to screen").click();
  await page.getByTitle("Open filters").click();
  await page.getByText("Show all").click();
  await expect(page.getByText("52 in view")).toBeVisible();
});

test("shortest path and disconnected endpoint", async ({ page }) => {
  await page.getByRole("button", { name: "Find path" }).click();
  const to = page.getByRole("combobox", { name: "To", exact: true });
  await to.selectOption({ label: "MCU main narrative · Timeline" });
  await page.getByText("Trace path").click();
  await expect(page.getByRole("alert")).toContainText("No connection");
  await to.selectOption({ label: "Gwyneth Paltrow · Actor" });
  await page.getByText("Trace path").click();
  await expect(page.locator(".pathlist")).toContainText("Pepper Potts");
  await expect(page.locator(".pathlist button").first()).toHaveText(
    "Tony Stark",
  );
  await page.getByText(/Exit path/).click();
  await expect(page.locator("h1")).toHaveText("Tony Stark");
});

test("mobile drawer and searchable evidence", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTitle("Open details").click();
  await expect(page.locator("h1")).toHaveText("Tony Stark");
  await page.getByTitle("Collapse details").click();
  await page.getByRole("searchbox").fill("Fury");
  await page.getByRole("button", { name: "Nick Fury Character" }).click();
  await page.getByTitle("Open details").click();
  await expect(page.locator("h1")).toHaveText("Nick Fury");
  await page.getByText("Evidence", { exact: true }).click();
  await expect(page.locator("article").first()).toContainText(
    "American Film Institute",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByTitle("Open filters")).toBeVisible();
});

test("drag the film node and expand its live neighborhood", async ({
  page,
}) => {
  const canvas = page.locator(".force-graph-container canvas").first();
  const filmPosition = () =>
    canvas.evaluate((el: HTMLCanvasElement) => {
      const { width, height } = el;
      const pixels = el
        .getContext("2d")!
        .getImageData(0, 0, width, height).data;
      let x = 0,
        y = 0,
        count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (
          pixels[i + 2] > 225 &&
          pixels[i] < 120 &&
          pixels[i + 1] > 125 &&
          pixels[i + 1] < 185 &&
          pixels[i + 3] > 200
        ) {
          x += (i / 4) % width;
          y += Math.floor(i / 4 / width);
          count++;
        }
      }
      const box = el.getBoundingClientRect();
      return count
        ? {
            x: box.left + ((x / count) * box.width) / width,
            y: box.top + ((y / count) * box.height) / height,
          }
        : null;
    });
  await expect.poll(filmPosition).not.toBeNull();
  const point = (await filmPosition())!;
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(180);
  await page.mouse.down();
  await page.mouse.move(point.x - 52, point.y - 35, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(async () => (await filmPosition())?.x)
    .toBeLessThan(point.x - 25);
  const moved = (await filmPosition())!;
  await page.mouse.move(moved.x, moved.y);
  await expect(page.locator("h1")).toHaveText("Tony Stark");
  await page.mouse.click(moved.x, moved.y, { delay: 100 });
  await expect(page.locator("h1")).toHaveText("Iron Man (2008)");
  await expect(page.getByText("13 in view")).toBeVisible();
});
