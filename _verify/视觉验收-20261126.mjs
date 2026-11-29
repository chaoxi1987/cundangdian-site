const task = await taskSpace(8);
const page = task.page("p1") || (await task.pages())[0];
const url = "file:///F:/AI/%E7%BD%91%E7%AB%99/%E7%BD%91%E7%AB%99%E9%A1%B9%E7%9B%AE/dist/week/pc/index.html";
const results = {};
async function setViewport(page, width, height = 1000, mobile = width <= 900) {
  await page.cdp("Emulation.clearDeviceMetricsOverride");
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.waitForTimeout(100);
  await page.waitForFunction(w => innerWidth === w, width, { timeout: 5000 });
}
await page.goto(url);
await page.waitForLoadState();
await setViewport(page, 1440, 1000, false);
await page.waitForFunction(() => !document.querySelector("[data-deal-tools]").hidden);
results.initial = await page.evaluate(() => ({
  sections: document.querySelectorAll("[data-deal-section]").length,
  visibleSections: [...document.querySelectorAll("[data-deal-section]")].filter(e => !e.hidden).length,
  sectionRows: [...document.querySelectorAll("[data-deal-section]")].map(e => e.querySelectorAll(".deal-row[data-deal-key]").length),
  resultHidden: document.querySelector("[data-deal-results]").hidden,
  count: document.querySelector("[data-deal-count]").textContent.trim()
}));
await page.fill("[data-deal-search]", "深海之印");
await page.waitForFunction(() => document.querySelectorAll("[data-deal-result-body] .deal-row").length === 1);
results.search = await page.evaluate(() => ({
  count: document.querySelector("[data-deal-result-count]").textContent.trim(),
  desktopRows: document.querySelectorAll("[data-deal-result-body] .deal-row").length,
  mobileCards: document.querySelectorAll("[data-deal-result-cards] .deal-mitem").length,
  allSectionsHidden: [...document.querySelectorAll("[data-deal-section]")].every(e => e.hidden),
  cells: document.querySelector("[data-deal-result-body] .deal-row").cells.length
}));
await page.selectOption("[data-deal-store]", "Epic Game Store");
results.store = await page.evaluate(() => ({
  count: document.querySelector("[data-deal-result-count]").textContent.trim(),
  stores: [...document.querySelectorAll("[data-deal-result-body] .deal-row")].map(e => e.dataset.store)
}));
await page.click("[data-deal-clear]");
await page.waitForFunction(() => [...document.querySelectorAll("[data-deal-section]")].filter(e => !e.hidden).length === 3);
await page.selectOption("[data-deal-filter]", "free");
results.free = await page.evaluate(() => ({
  count: document.querySelector("[data-deal-result-count]").textContent.trim(),
  desktopRows: document.querySelectorAll("[data-deal-result-body] .deal-row").length,
  mobileCards: document.querySelectorAll("[data-deal-result-cards] .deal-mitem").length
}));
await page.selectOption("[data-deal-filter]", "all");
await page.selectOption("[data-deal-sort]", "price");
results.sortPrice = await page.evaluate(() => ({
  count: document.querySelector("[data-deal-result-count]").textContent.trim(),
  firstPrice: document.querySelector("[data-deal-result-body] .deal-row").dataset.price
}));
await page.selectOption("[data-deal-sort]", "cut");
results.sortCut = await page.evaluate(() => ({ firstCut: document.querySelector("[data-deal-result-body] .deal-row").dataset.cut }));
await page.selectOption("[data-deal-sort]", "deadline");
results.sortDeadline = await page.evaluate(() => ({ firstUntil: document.querySelector("[data-deal-result-body] .deal-row").dataset.until }));
await page.fill("[data-deal-search]", "不存在的游戏xyz");
results.empty = await page.evaluate(() => ({
  rows: document.querySelectorAll("[data-deal-result-body] .deal-row").length,
  colSpan: document.querySelector("[data-deal-result-body] td").colSpan,
  emptyShown: !document.querySelector("[data-deal-empty]").hidden,
  count: document.querySelector("[data-deal-result-count]").textContent.trim()
}));
await page.click("[data-deal-clear]");
results.responsive = [];
for (const width of [1440, 1024, 901, 900, 768, 640, 390, 320]) {
  const mobile = width <= 900;
  await setViewport(page, width, 1000, mobile);
  const m = await page.evaluate(() => {
    const box = s => { const r = document.querySelector(s).getBoundingClientRect(); return { width: +r.width.toFixed(1), height: +r.height.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1) }; };
    const root = document.documentElement;
    return {
      viewport: innerWidth,
      client: root.clientWidth,
      scrollWidth: root.scrollWidth,
      search: box(".deal-tools__field--search input"),
      selects: [...document.querySelectorAll(".deal-tools select")].map(e => +e.getBoundingClientRect().width.toFixed(1)),
      tableDisplay: getComputedStyle(document.querySelector(".deal-table-wrap--pc .deal-table")).display,
      cardsDisplay: getComputedStyle(document.querySelector("[data-deal-section] .deal-mcards")).display,
      hero: [...document.querySelectorAll(".deal-hero__item")].map(e => { const r = e.getBoundingClientRect(); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) }; }),
      priceAndLowSameLine: (() => {
        const c = document.querySelector(".deal-mitem");
        if (!c || getComputedStyle(c).display === "none") return null;
        const p = c.querySelector(".deal-mprice").getBoundingClientRect();
        const l = c.querySelector(".deal-mlow").getBoundingClientRect();
        return Math.abs(p.y - l.y) < 3;
      })()
    };
  });
  results.responsive.push(m);
}
await setViewport(page, 1440, 1000, false);
await page.evaluate(() => document.querySelector('.topbar__tools button[data-theme-btn="dark"]').click());
await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
results.contrast = await page.evaluate(() => {
  const parse = c => { const m = c.match(/[\d.]+/g); if (!m) return [0,0,0,0]; return [+m[0],+m[1],+m[2],m[3] === undefined ? 1 : +m[3]]; };
  const over = (fg, bg) => { const a = fg[3] + bg[3] * (1 - fg[3]); return a === 0 ? [0,0,0,0] : [(fg[0]*fg[3]+bg[0]*bg[3]*(1-fg[3]))/a,(fg[1]*fg[3]+bg[1]*bg[3]*(1-fg[3]))/a,(fg[2]*fg[3]+bg[2]*bg[3]*(1-fg[3]))/a,a]; };
  const bgOf = el => {
    const layers = [];
    let n = el;
    while (n && n !== document.documentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c[3] > 0) layers.push(c);
      n = n.parentElement;
    }
    let bg = [255,255,255,1];
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return bg;
  };
  const lum = c => { const a = c.slice(0,3).map(v => { v /= 255; return v <= .04045 ? v/12.92 : Math.pow((v+.055)/1.055,2.4); }); return .2126*a[0]+.7152*a[1]+.0722*a[2]; };
  const ratio = (a,b) => { const x = lum(a), y = lum(b); return +((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2); };
  const sels = [".deal-tools__field--search input", ".deal-price__main", ".deal-row__orig", ".deal-low__badge--new", ".deal-low__badge--match", ".deal-low__badge--free", ".deal-row__until", ".deal-row__src a"];
  return {
    theme: document.documentElement.dataset.theme,
    values: sels.map(s => {
      const e = document.querySelector(s);
      if (!e) return { selector: s, missing: true };
      const bg = bgOf(e);
      const fg = over(parse(getComputedStyle(e).color), bg);
      return { selector: s, ratio: ratio(fg,bg), color: getComputedStyle(e).color, background: getComputedStyle(e).backgroundColor };
    })
  };
});
await page.evaluate(() => document.querySelector("[data-deal-section]").scrollIntoView({ block: "start" }));
await page.screenshot({ path: "F:/AI/网站/网站项目/_verify/预览-史低页-20261126-后-桌面表格-夜间.png" });
await page.evaluate(() => document.querySelector('.topbar__tools button[data-theme-btn="light"]').click());
const nojsPage = task.page("p2") || (await task.pages()).find(p => p.label === "p2");
if (!nojsPage) throw new Error("缺少 p2 页面");
await setViewport(nojsPage, 390, 1000, true);
await nojsPage.cdp("Emulation.setScriptExecutionDisabled", { value: true });
await nojsPage.goto(url + "?nojs=1", { timeout: 30000, waitUntil: "domcontentloaded" });
await nojsPage.waitForLoadState("domcontentloaded");
results.nojs = await nojsPage.evaluate(() => ({
  toolsHidden: document.querySelector("[data-deal-tools]").hidden,
  sections: document.querySelectorAll("[data-deal-section]").length,
  sectionRows: [...document.querySelectorAll("[data-deal-section]")].map(e => e.querySelectorAll(".deal-row[data-deal-key]").length),
  mobileCards: document.querySelectorAll("[data-deal-section] .deal-mitem").length,
  resultsHidden: document.querySelector("[data-deal-results]").hidden
}));
await nojsPage.cdp("Emulation.setScriptExecutionDisabled", { value: false });
console.log(JSON.stringify(results, null, 2));
