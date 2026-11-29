const base = "http://127.0.0.1:8765";
const outDir = "F:/AI/网站/网站项目/_verify";
const task = await taskSpace("mobile polish final check");
const page = task.page("p1");

async function setViewport(width, height = 900, touch = true) {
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
  await page.waitForFunction(
    (w) => window.innerWidth === w,
    width,
    { timeout: 5000 }
  );
}

async function metrics() {
  return page.evaluate(() => {
    const pick = (selector) => document.querySelector(selector);
    const style = (selector) => {
      const el = pick(selector);
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        fontSize: cs.fontSize,
        lineHeight: cs.lineHeight,
        minWidth: cs.minWidth,
        minHeight: cs.minHeight,
        width: Math.round(r.width * 10) / 10,
        height: Math.round(r.height * 10) / 10,
        display: cs.display,
        lineClamp: cs.webkitLineClamp,
        whiteSpace: cs.whiteSpace,
        overflow: cs.overflow,
      };
    };
    const star = pick(".fav-star");
    let starHit = null;
    if (star) {
      const cs = getComputedStyle(star, "::before");
      starHit = {
        content: cs.content,
        position: cs.position,
        top: cs.top,
        right: cs.right,
        bottom: cs.bottom,
        left: cs.left,
      };
    }
    return {
      viewport: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      coarse: matchMedia("(pointer: coarse)").matches,
      placeholder: pick("#site-search")?.getAttribute("placeholder") || null,
      brand: style(".brand.sel"),
      cardName: style(".site-grid .site-card__name"),
      cardDesc: style(".site-grid .site-card__desc"),
      featureTitle: style(".feature-strip__title"),
      totop: style(".totop"),
      blogSearch: style(".blog-search.px-frame"),
      blogTag: style(".blog-tags .tag-chip"),
      catChip: style(".cat-card .chip"),
      subChip: style(".cat-subs .chip"),
      filterChip: style(".filter-row .chip"),
      groupChip: style(".cat-subs--group .chip"),
      starHit,
    };
  });
}

const results = [];
for (const width of [320, 375, 640, 900, 1440]) {
  await page.goto(base + "/", { waitUntil: "load" });
  await setViewport(width, 900, width < 1440);
  await page.evaluate(async () => { await document.fonts.ready; });
  const home = await metrics();
  results.push({ page: "home", ...home });

  if (width === 375) {
    await page.screenshot({ path: outDir + "/预览-移动端收尾-20261127-首页375.png" });
  }

  await page.goto(base + "/c/retro/", { waitUntil: "load" });
  await page.evaluate(async () => { await document.fonts.ready; });
  const retro = await metrics();
  results.push({ page: "retro", ...retro });

  if (width === 375) {
    await page.screenshot({ path: outDir + "/预览-移动端收尾-20261127-复古375.png" });
  }

  await page.goto(base + "/blog/", { waitUntil: "load" });
  await page.evaluate(async () => { await document.fonts.ready; });
  const blog = await metrics();
  results.push({ page: "blog", ...blog });

  if (width === 375) {
    await page.screenshot({ path: outDir + "/预览-移动端收尾-20261127-文章375.png" });
  }

  await page.goto(base + "/pokemon/", { waitUntil: "load" });
  await page.evaluate(async () => { await document.fonts.ready; });
  const pokemon = await metrics();
  results.push({ page: "pokemon", ...pokemon });

  if (width === 375) {
    await page.screenshot({ path: outDir + "/预览-移动端收尾-20261127-宝可梦375.png" });
  }
}

console.log(JSON.stringify(results, null, 2));
await task.finish({ keep: [] });
