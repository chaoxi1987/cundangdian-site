const task = await taskSpace("ridge-racer article publication review");
const page = task.page("p1");
const base = "http://127.0.0.1:8765";
const shot = "F:/AI/网站/网站项目/_verify/previews/ridge-racer-20261126";

await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await page.goto(base + "/blog/2026-11-26-ridge-racer-series/");
await page.waitForLoadState();
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForFunction(() => [...document.images].every(img => img.complete));
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: shot + "/article-desktop-top.png" });

const desktop = await page.evaluate(() => ({
  title: document.title,
  h1: document.querySelector("h1")?.textContent?.trim(),
  h1Count: document.querySelectorAll("h1").length,
  categoryCrumb: document.querySelector(".crumb a:last-child")?.textContent?.trim(),
  archive: document.querySelector(".page-hero__meta")?.textContent?.match(/存档\s*\d+/)?.[0],
  cover: (() => {
    const img = document.querySelector(".post-cover img");
    return img ? { src: img.getAttribute("src"), width: img.naturalWidth, height: img.naturalHeight, complete: img.complete } : null;
  })(),
  bodyImages: [...document.querySelectorAll(".prose img")].map(img => ({
    src: img.getAttribute("src"),
    width: img.naturalWidth,
    height: img.naturalHeight,
    complete: img.complete,
  })),
  internalLinks: [...document.querySelectorAll(".prose a")].map(a => ({ text: a.textContent.trim(), href: a.getAttribute("href") })),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  bodyTextHasThreeViews: document.querySelector(".prose")?.textContent.includes("资料说法不一"),
  bodyTextHasNitrous2004: document.querySelector(".prose")?.textContent.includes("2004 年 PSP 版才正式加入"),
}));

await page.goto(base + "/blog/c/cartridge/");
await page.waitForLoadState();
const category = await page.evaluate(() => ({
  h1: document.querySelector("h1")?.textContent?.trim(),
  hasArticle: [...document.querySelectorAll("a")].some(a => a.getAttribute("href")?.includes("2026-11-26-ridge-racer-series")),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));

await page.goto(base + "/blog/");
await page.waitForLoadState();
const listing = await page.evaluate(() => ({
  hasArticle: [...document.querySelectorAll("a")].some(a => a.getAttribute("href")?.includes("2026-11-26-ridge-racer-series")),
  firstCard: document.querySelector(".post-card__title")?.textContent?.trim(),
  postCount: document.querySelectorAll(".post-card").length,
}));

await page.goto(base + "/blog/2026-11-26-ridge-racer-series/");
await page.waitForLoadState();
await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 390,
  height: 844,
  deviceScaleFactor: 1,
  mobile: true,
});
await page.screenshot({ path: shot + "/article-mobile-top.png" });
await page.evaluate(() => window.scrollTo(0, document.querySelector(".prose").offsetTop + 500));
await page.screenshot({ path: shot + "/article-mobile-body.png" });
const mobile = await page.evaluate(() => ({
  viewport: document.documentElement.clientWidth,
  scrollWidth: document.documentElement.scrollWidth,
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  overflowing: [...document.querySelectorAll("body *")].filter(el => {
    const r = el.getBoundingClientRect();
    return r.right > document.documentElement.clientWidth + 1 || r.left < -1;
  }).slice(0, 12).map(el => ({ tag: el.tagName, cls: el.className, left: Math.round(el.getBoundingClientRect().left), right: Math.round(el.getBoundingClientRect().right) })),
  imagesFit: [...document.querySelectorAll(".post-cover img, .prose img")].every(img => img.getBoundingClientRect().width <= document.documentElement.clientWidth),
}));

console.log(JSON.stringify({ desktop, category, listing, mobile }, null, 2));
