const task = await taskSpace("NS deals article preview 20261125");
const page = task.page("p1");
const out = "F:/AI/网站/网站项目/_verify/previews/ns-deals-20261125";
const url = "http://127.0.0.1:8130/_verify/previews/ns-deals-20261125/index.html";
await page.goto(url, { timeout: 30000 });
await page.waitForLoadState("load");

await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
  screenWidth: 1440,
  screenHeight: 1000,
});
await page.waitForFunction(() => document.querySelectorAll(".prose table").length === 3);

const desktop = await page.evaluate(() => {
  const tables = [...document.querySelectorAll(".prose table")];
  return {
    viewport: { width: innerWidth, height: innerHeight },
    documentWidth: document.documentElement.scrollWidth,
    tables: tables.map((table) => ({
      rows: table.querySelectorAll("tbody tr").length,
      wrapWidth: table.closest(".table-wrap").clientWidth,
      tableWidth: table.scrollWidth,
      semanticColumns: table.querySelectorAll("th[class*='col-']").length,
      taggedCells: table.querySelectorAll(".tag").length,
    })),
    titleFont: getComputedStyle(document.querySelector(".preview-hero h1")).fontFamily,
    articleH2Font: getComputedStyle(document.querySelector(".prose h2")).fontFamily,
    coverRatio: (() => {
      const r = document.querySelector(".feature-cover").getBoundingClientRect();
      return +(r.width / r.height).toFixed(3);
    })(),
    logoLoaded: (() => {
      const img = document.querySelector(".preview-sitebar img");
      return img.complete && img.naturalWidth > 0;
    })(),
  };
});
await page.screenshot({ path: `${out}/desktop-cover-light.png` });
await page.evaluate(() => document.querySelector(".table-wrap").scrollIntoView({ block: "start", behavior: "instant" }));
await page.screenshot({ path: `${out}/desktop-table-light.png` });
await page.click("#theme-toggle", { label: "switch preview to dark" });
await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
await page.screenshot({ path: `${out}/desktop-table-dark.png` });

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
const mobile = await page.evaluate(() => {
  const tables = [...document.querySelectorAll(".prose table")];
  return {
    viewport: { width: innerWidth, height: innerHeight },
    documentWidth: document.documentElement.scrollWidth,
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
    stickyName: getComputedStyle(tables[0].querySelector("tbody .col-name")).position,
    swipeHintDisplay: getComputedStyle(document.querySelector(".table-swipe-hint")).display,
    tables: tables.map((table) => {
      const wrap = table.closest(".table-wrap");
      return {
        wrapWidth: wrap.clientWidth,
        tableWidth: table.scrollWidth,
        scrollable: table.scrollWidth > wrap.clientWidth,
      };
    }),
  };
});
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

console.log(JSON.stringify({ taskSpaceId: task.spaceId, page: page.label, desktop, mobile }, null, 2));
