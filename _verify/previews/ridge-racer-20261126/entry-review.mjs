const task = await taskSpace("ridge-racer article entry review");
const page = task.page("p1");
const base = "http://127.0.0.1:8765";

await page.goto(base + "/blog/");
await page.waitForLoadState();
const listing = await page.evaluate(() => ({
  articleLinks: [...document.querySelectorAll('a[href*="2026-11-26-ridge-racer-series"]')].map(a => ({ text: a.textContent.replace(/\s+/g, " ").trim(), href: a.getAttribute("href") })),
  firstArticleTitle: document.querySelector("main h2, main h3, .post-card__title")?.textContent?.trim(),
  visibleArticleLinks: [...document.querySelectorAll('a[href*="2026-11-26-ridge-racer-series"]')].filter(a => a.getBoundingClientRect().width > 0).length,
}));

await page.goto(base + "/");
await page.waitForLoadState();
const home = await page.evaluate(() => ({
  articleLinks: [...document.querySelectorAll('a[href*="2026-11-26-ridge-racer-series"]')].map(a => ({ text: a.textContent.replace(/\s+/g, " ").trim(), href: a.getAttribute("href") })),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));

await page.goto(base + "/blog/2026-11-26-ridge-racer-series/");
await page.waitForLoadState();
const links = await page.evaluate(async () => {
  const hrefs = [...new Set([...document.querySelectorAll(".prose a")].map(a => a.getAttribute("href")))];
  return Promise.all(hrefs.map(async href => {
    const r = await fetch(new URL(href, location.href));
    return { href, status: r.status };
  }));
});

console.log(JSON.stringify({ listing, home, links }, null, 2));
await task.finish({ keep: [] });
