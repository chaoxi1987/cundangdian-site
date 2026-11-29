const fs = await import("node:fs/promises");
const outDir = "F:/AI/网站/网站项目/_verify/previews/ns-deals-20261125";
const url = "http://127.0.0.1:8131/blog/2026-11-25-switch-deals/";
const task = await taskSpace(4);
let page = (await task.pages()).find((item) => item.label === "p2");
if (!page) page = await task.newPage();

async function setViewport(width, height, mobile) {
  await page.cdp("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile,
    screenWidth: width, screenHeight: height
  });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 1 });
}

async function inspect(label) {
  return page.evaluate((label) => {
    const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const lum = (c) => c.map((v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (el) => {
      let n = el;
      while (n) {
        const bg = getComputedStyle(n).backgroundColor;
        if (bg && bg !== "transparent" && !/rgba\([^)]*,\s*0\)/.test(bg)) return bg;
        n = n.parentElement;
      }
      return "rgb(255,255,255)";
    };
    const contrast = (el) => {
      const a = lum(rgb(getComputedStyle(el).color));
      const b = lum(rgb(bgOf(el)));
      return +(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05))).toFixed(2);
    };
    const tables = [...document.querySelectorAll("table.deal-table")];
    const cover = document.querySelector(".post-cover img");
    const wrap = document.querySelector(".deal-table-wrap");
    const firstTable = tables[0];
    const name = firstTable?.querySelector("tbody .col-name");
    const index = firstTable?.querySelector("tbody .col-index");
    const price = firstTable?.querySelector("tbody .price-main");
    const broken = [...document.images].filter((img) => img.getAttribute("src") && img.complete && img.naturalWidth === 0).map((img) => img.src);
    return {
      label,
      path: location.pathname,
      viewport: [innerWidth, innerHeight],
      docWidth: document.documentElement.scrollWidth,
      cover: cover ? { natural: [cover.naturalWidth, cover.naturalHeight], ratio: +(cover.getBoundingClientRect().width / cover.getBoundingClientRect().height).toFixed(3), loaded: cover.complete && cover.naturalWidth > 0 } : null,
      titleFont: getComputedStyle(document.querySelector(".page-hero__title")).fontFamily,
      h2Font: getComputedStyle(document.querySelector(".prose h2")).fontFamily,
      proseSize: getComputedStyle(document.querySelector(".prose p")).fontSize,
      proseLine: getComputedStyle(document.querySelector(".prose p")).lineHeight,
      tables: tables.map((t) => {
        const tableWrap = t.closest(".deal-table-wrap");
        const tablePrice = t.querySelector("tbody .price-main");
        const wrapRect = tableWrap.getBoundingClientRect();
        const priceRect = tablePrice.getBoundingClientRect();
        return {
          rows: t.tBodies[0].rows.length,
          tags: t.querySelectorAll(".tag").length,
          expired: t.querySelectorAll("tr.is-expired").length,
          ending: t.querySelectorAll("tr.is-ending").length,
          wrap: { client: tableWrap.clientWidth, scroll: tableWrap.scrollWidth, left: Math.round(wrapRect.left), right: Math.round(wrapRect.right) },
          price: { left: Math.round(priceRect.left), right: Math.round(priceRect.right), text: tablePrice.textContent.trim() },
          priceFullyVisible: priceRect.left >= wrapRect.left && priceRect.right <= wrapRect.right
        };
      }),
      mobileSubline: document.querySelectorAll(".mobile-subline").length,
      tableScroll: wrap ? { client: wrap.clientWidth, scroll: wrap.scrollWidth } : null,
      sticky: name ? { index: getComputedStyle(index).position, indexLeft: getComputedStyle(index).left, name: getComputedStyle(name).position, nameLeft: getComputedStyle(name).left } : null,
      priceRect: price ? { left: Math.round(price.getBoundingClientRect().left), right: Math.round(price.getBoundingClientRect().right), text: price.textContent.trim() } : null,
      broken,
      contrast: Object.fromEntries([
        ["title", document.querySelector(".page-hero__title")],
        ["body", document.querySelector(".prose p")],
        ["price", price],
        ["tagNew", document.querySelector(".tag--new")],
        ["tagEnding", document.querySelector(".tag--ending")],
        ["note", document.querySelector(".col-note")]
      ].filter(([, el]) => el).map(([key, el]) => [key, contrast(el)]))
    };
  }, label);
}

await setViewport(1440, 1000, false);
await page.goto(url, { timeout: 60000 });
await page.waitForLoadState("load", { timeout: 60000 });
await page.evaluate(() => window.scrollTo({ top: 500, behavior: "instant" }));
await page.waitForFunction(() => {
  const img = document.querySelector(".post-cover img");
  return img && img.complete && img.naturalWidth > 0;
}, undefined, { timeout: 15000 });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
await page.screenshot({ path: `${outDir}/formal-desktop-top.png`, fullPage: false });
const desktopTop = await inspect("desktop-top");
await page.evaluate(() => document.querySelector(".deal-table-wrap").scrollIntoView({ block: "start", behavior: "instant" }));
await page.screenshot({ path: `${outDir}/formal-desktop-table.png`, fullPage: false });
const desktopTable = await inspect("desktop-table");

await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
await page.screenshot({ path: `${outDir}/formal-desktop-dark-table.png`, fullPage: false });
const desktopDark = await inspect("desktop-dark-table");
await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });

await setViewport(390, 844, true);
await page.goto(url, { timeout: 60000 });
await page.waitForLoadState("load", { timeout: 60000 });
await page.evaluate(() => window.scrollTo({ top: 500, behavior: "instant" }));
await page.waitForFunction(() => {
  const img = document.querySelector(".post-cover img");
  return img && img.complete && img.naturalWidth > 0;
}, undefined, { timeout: 15000 });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
await page.screenshot({ path: `${outDir}/formal-mobile-top.png`, fullPage: false });
const mobileTop = await inspect("mobile-top");
await page.evaluate(() => {
  const wrap = document.querySelector(".deal-table-wrap");
  wrap.scrollIntoView({ block: "start", behavior: "instant" });
  wrap.scrollLeft = 0;
});
await page.screenshot({ path: `${outDir}/formal-mobile-table-initial.png`, fullPage: false });
const mobileTableInitial = await inspect("mobile-table-initial");
await page.evaluate(() => { document.querySelector(".deal-table-wrap").scrollLeft = 180; });
await page.screenshot({ path: `${outDir}/formal-mobile-table.png`, fullPage: false });
const mobileTable = await inspect("mobile-table");

const report = { desktopTop, desktopTable, desktopDark, mobileTop, mobileTableInitial, mobileTable };
await fs.writeFile(`${outDir}/formal-browser-report.json`, JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify(report, null, 2));
