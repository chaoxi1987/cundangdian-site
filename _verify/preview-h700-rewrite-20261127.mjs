const base = "http://127.0.0.1:8765/blog/2026-11-26-h700-system-map/";
const outDir = "F:/AI/网站/网站项目/_verify";
const task = await taskSpace("h700 rewrite final preview 20261127");
const page = task.page("p1");

async function setViewport(width, height = 1000, touch = false) {
  await page.cdp("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width <= 900,
  });
  await page.cdp("Emulation.setTouchEmulationEnabled", {
    enabled: touch,
    maxTouchPoints: touch ? 5 : 1,
  });
  await page.waitForFunction((w) => window.innerWidth === w, width, { timeout: 5000 });
}

async function metrics() {
  return page.evaluate(() => {
    const tables = [...document.querySelectorAll("table")].map((table) => {
      const wrap = table.parentElement;
      const cs = getComputedStyle(wrap);
      return {
        tag: table.tagName,
        width: Math.round(table.getBoundingClientRect().width),
        wrapWidth: Math.round(wrap.getBoundingClientRect().width),
        overflowX: cs.overflowX,
        inArticle: Boolean(table.closest("article")),
      };
    });
    return {
      viewport: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      h1: document.querySelector("h1")?.textContent.trim(),
      h2Count: document.querySelectorAll("article h2").length,
      tableCount: document.querySelectorAll("table").length,
      firstWrap: document.querySelector(".table-wrap")?.innerHTML.slice(0, 240) || null,
      firstWrapChildren: [...(document.querySelector(".table-wrap")?.children || [])].map((el) => el.tagName),
      tables,
      oldPhrases: ["四盆冷水", "底账摊开", "全部秘密", "天花板", "没有压力", "卷到"].filter((s) => document.body.innerText.includes(s)),
    };
  });
}

const results = [];
await page.goto(base, { waitUntil: "load" });
await setViewport(1440, 1000, false);
await page.evaluate(async () => { await document.fonts.ready; });
results.push({ page: "desktop", ...(await metrics()) });
await page.screenshot({ path: outDir + "/预览-H700改写-桌面.png" });

await page.goto(base, { waitUntil: "load" });
await setViewport(375, 812, true);
await page.evaluate(async () => { await document.fonts.ready; });
results.push({ page: "mobile", ...(await metrics()) });
await page.screenshot({ path: outDir + "/预览-H700改写-手机.png" });

const tableScrollTop = await page.evaluate(() => {
  document.documentElement.style.scrollBehavior = "auto";
  const h2 = [...document.querySelectorAll("article h2")].find((el) => el.textContent.includes("路线一"));
  const top = h2 ? h2.getBoundingClientRect().top + window.scrollY - 20 : 0;
  document.scrollingElement.scrollTop = top;
  return top;
});
await page.waitForFunction((top) => Math.abs(window.scrollY - top) < 2, tableScrollTop, { timeout: 5000 });
console.log("tablePosition", await page.evaluate(() => {
  const wrap = document.querySelector(".table-wrap");
  const table = wrap?.querySelector("table");
  const wr = wrap?.getBoundingClientRect();
  const tr = table?.getBoundingClientRect();
  return {
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    wrapLeft: wr?.left,
    wrapRight: wr?.right,
    wrapWidth: wr?.width,
    wrapScrollLeft: wrap?.scrollLeft,
    tableLeft: tr?.left,
    tableRight: tr?.right,
    tableWidth: tr?.width,
  };
}));
await page.screenshot({ path: outDir + "/预览-H700改写-手机参数表.png" });

console.log(JSON.stringify(results, null, 2));
await task.finish({ keep: [] });
