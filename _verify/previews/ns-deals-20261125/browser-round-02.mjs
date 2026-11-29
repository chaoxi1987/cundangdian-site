const task = await taskSpace(3);
const page = task.page("p1");
const out = "F:/AI/网站/网站项目/_verify/previews/ns-deals-20261125";
const url = "http://127.0.0.1:8130/_verify/previews/ns-deals-20261125/index.html";
await page.goto(url, { timeout: 30000 });
await page.waitForFunction(() => document.querySelectorAll(".prose table").length === 3);

await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
  screenWidth: 1440,
  screenHeight: 1000,
});
await page.screenshot({ path: `${out}/desktop-cover-light.png` });
await page.evaluate(() => document.querySelector(".table-wrap").scrollIntoView({ block: "start", behavior: "instant" }));
await page.screenshot({ path: `${out}/desktop-table-light.png` });
await page.click("#theme-toggle", { label: "switch preview to dark" });
await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
await page.screenshot({ path: `${out}/desktop-table-dark.png` });
const desktop = await page.evaluate(() => {
  const cover = document.querySelector(".feature-cover").getBoundingClientRect();
  return {
    coverWidth: cover.width,
    coverHeight: cover.height,
    coverRatio: +(cover.width / cover.height).toFixed(3),
    titleFont: getComputedStyle(document.querySelector(".preview-hero h1")).fontFamily,
    h2Font: getComputedStyle(document.querySelector(".prose h2")).fontFamily,
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  };
});

await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 390,
  height: 844,
  deviceScaleFactor: 1,
  mobile: true,
  screenWidth: 390,
  screenHeight: 844,
});
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
await page.screenshot({ path: `${out}/mobile-cover-dark.png` });
await page.evaluate(() => document.querySelector(".table-wrap").scrollIntoView({ block: "start", behavior: "instant" }));
await page.screenshot({ path: `${out}/mobile-table-dark-start.png` });
await page.evaluate(() => {
  const wrap = document.querySelector(".table-wrap");
  wrap.scrollLeft = wrap.scrollWidth;
});
await page.screenshot({ path: `${out}/mobile-table-dark-end.png` });
await page.click("#theme-toggle", { label: "switch preview to light" });
await page.waitForFunction(() => document.documentElement.dataset.theme === "light");
await page.screenshot({ path: `${out}/mobile-table-light-end.png` });
const mobile = await page.evaluate(() => {
  const cover = document.querySelector(".feature-cover").getBoundingClientRect();
  const wrap = document.querySelector(".table-wrap");
  return {
    coverWidth: cover.width,
    coverHeight: cover.height,
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
    wrapWidth: wrap.clientWidth,
    tableWidth: wrap.querySelector("table").scrollWidth,
    stickyName: getComputedStyle(wrap.querySelector("tbody .col-name")).position,
    swipeHint: getComputedStyle(document.querySelector(".table-swipe-hint")).display,
  };
});

await page.click('[data-view="mobile"]', { label: "enable phone preview" });
await page.waitForFunction(() => document.body.classList.contains("mobile-preview"));
await page.click('[data-view="desktop"]', { label: "enable desktop preview" });
await page.waitForFunction(() => !document.body.classList.contains("mobile-preview"));

console.log(JSON.stringify({ taskSpaceId: task.spaceId, desktop, mobile, controls: "PASS" }, null, 2));
