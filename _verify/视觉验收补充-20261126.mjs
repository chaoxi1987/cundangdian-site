const task = await taskSpace(8);
const page = task.page("p1");
const url = "file:///F:/AI/%E7%BD%91%E7%AB%99/%E7%BD%91%E7%AB%99%E9%A1%B9%E7%9B%AE/dist/week/pc/index.html";
async function viewport(width, height = 1000, mobile = width <= 640) {
  await page.cdp("Emulation.clearDeviceMetricsOverride");
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.waitForTimeout(100);
  await page.waitForFunction(w => innerWidth === w, width);
}
async function contrast() {
  return page.evaluate(() => {
    const parse = c => {
      const srgb = c.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/);
      if (srgb) return [+srgb[1] * 255, +srgb[2] * 255, +srgb[3] * 255, srgb[4] === undefined ? 1 : +srgb[4]];
      const m = c.match(/[\d.]+/g);
      if (!m) return [0,0,0,0];
      return [+m[0],+m[1],+m[2],m[3] === undefined ? 1 : +m[3]];
    };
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
    const sels = [".deal-tools__field--search input", ".deal-price__main", ".deal-row__orig", ".deal-low__badge--new", ".deal-low__badge--match", ".deal-low__badge--free", ".deal-low__badge--near", ".deal-row__until", ".deal-row__src a"];
    return { theme: document.documentElement.dataset.theme, values: sels.map(s => {
      const e = document.querySelector(s);
      if (!e) return { selector: s, missing: true };
      const bg = bgOf(e), fg = over(parse(getComputedStyle(e).color), bg);
      return { selector: s, ratio: ratio(fg,bg), color: getComputedStyle(e).color, background: getComputedStyle(e).backgroundColor };
    }) };
  });
}
const out = {};
await page.goto(url);
await page.waitForLoadState();
await viewport(1440, 1100, false);
await page.fill("[data-deal-search]", "深渊之印");
await page.waitForFunction(() => document.querySelector("[data-deal-result-count]").textContent.includes("显示 1 /"));
out.search = await page.evaluate(() => ({
  count: document.querySelector("[data-deal-result-count]").textContent.trim(),
  desktopRows: document.querySelectorAll("[data-deal-result-body] .deal-row").length,
  mobileCards: document.querySelectorAll("[data-deal-result-cards] .deal-mitem").length,
  name: document.querySelector("[data-deal-result-body] .deal-row").dataset.name,
  store: document.querySelector("[data-deal-result-body] .deal-row").dataset.store,
  cells: document.querySelector("[data-deal-result-body] .deal-row").cells.length
}));
await page.selectOption("[data-deal-store]", "Epic Game Store");
out.searchAndStore = await page.evaluate(() => ({ count: document.querySelector("[data-deal-result-count]").textContent.trim(), desktopRows: document.querySelectorAll("[data-deal-result-body] .deal-row").length, mobileCards: document.querySelectorAll("[data-deal-result-cards] .deal-mitem").length }));
await page.click("[data-deal-clear]");
await page.selectOption("[data-deal-filter]", "low");
out.low = await page.evaluate(() => {
  const rows = [...document.querySelectorAll("[data-deal-result-body] .deal-row")];
  return { count: rows.length, cards: document.querySelectorAll("[data-deal-result-cards] .deal-mitem").length, onlyHistoricalLow: rows.every(e => ["new","match"].includes(e.dataset.lowKind)) };
});
await page.selectOption("[data-deal-filter]", "all");
out.sorting = {};
for (const mode of ["price","cut","deadline"]) {
  await page.selectOption("[data-deal-sort]", mode);
  out.sorting[mode] = await page.evaluate(mode => {
    const rows = [...document.querySelectorAll("[data-deal-result-body] .deal-row")];
    const n = a => a === null || a === "" ? Infinity : Number(a);
    if (mode === "price") return { count: rows.length, ascending: rows.every((e,i,a) => i === 0 || n(a[i-1].dataset.price) <= n(e.dataset.price)) };
    if (mode === "cut") return { count: rows.length, descending: rows.every((e,i,a) => i === 0 || n(a[i-1].dataset.cut) >= n(e.dataset.cut)) };
    const ms = t => { const m = /^(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/.exec(t || ""); return m ? Date.parse("2026-"+m[1]+"-"+m[2]+"T"+m[3]+":"+m[4]+":00+08:00") : Infinity; };
    return { count: rows.length, ascending: rows.every((e,i,a) => i === 0 || ms(a[i-1].dataset.until) <= ms(e.dataset.until)) };
  }, mode);
}
await page.click("[data-deal-clear]");
await page.evaluate(() => document.querySelector('.topbar__tools button[data-theme-btn="light"]').click());
await page.waitForFunction(() => document.documentElement.dataset.theme === "light");
out.lightContrast = await contrast();
await page.evaluate(() => { const e = document.querySelector("[data-deal-section]"); e.scrollIntoView({ behavior: "instant", block: "start" }); document.scrollingElement.scrollTop -= 16; });
await page.waitForTimeout(200);
await page.screenshot({ path: "F:/AI/网站/网站项目/_verify/预览-史低页-20261126-后-桌面表格.png" });
await viewport(390, 1000, true);
await page.evaluate(() => { const e = document.querySelector("[data-deal-section] .deal-mitem"); e.scrollIntoView({ behavior: "instant", block: "start" }); document.scrollingElement.scrollTop -= 16; });
await page.waitForTimeout(200);
await page.screenshot({ path: "F:/AI/网站/网站项目/_verify/预览-史低页-20261126-后-手机卡片.png" });
console.log(JSON.stringify(out, null, 2));
