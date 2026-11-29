const task = await taskSpace(3);
const page = task.page("p1");
await page.goto("http://127.0.0.1:8130/_verify/previews/ns-deals-20261125/index.html", { timeout: 30000 });
await page.waitForFunction(() => document.querySelectorAll(".prose table").length === 3);
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false, screenWidth: 1440, screenHeight: 1000 });

async function checkTheme(theme) {
  await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
  return page.evaluate(() => {
    const parse = (color) => color.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = (rgb) => rgb.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bg = (node) => {
      let el = node;
      while (el) {
        const color = getComputedStyle(el).backgroundColor;
        if (color && color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent') return parse(color);
        el = el.parentElement;
      }
      return [255, 255, 255];
    };
    const ratio = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const a = lum(parse(getComputedStyle(el).color));
      const b = lum(bg(el));
      return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2);
    };
    return {
      bodyText: ratio('.prose p'),
      gameName: ratio('.prose .col-name'),
      price: ratio('.price-main'),
      newLowTag: ratio('.tag--new'),
      normalTag: ratio('.tag--normal'),
      mutedMeta: ratio('.preview-meta'),
    };
  });
}

const links = await page.evaluate(async () => {
  const hrefs = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((href) => href && !href.startsWith('#'));
  const unique = [...new Set(hrefs)];
  const failed = [];
  for (const href of unique) {
    try {
      const response = await fetch(href, { method: 'HEAD' });
      if (!response.ok) failed.push({ href, status: response.status });
    } catch (error) {
      failed.push({ href, error: String(error) });
    }
  }
  return { checked: unique.length, failed };
});

const light = await checkTheme('light');
const dark = await checkTheme('dark');
const result = { taskSpaceId: task.spaceId, links, light, dark };
console.log(JSON.stringify(result, null, 2));
if (links.failed.length || Object.values(light).some((v) => v < 4.5) || Object.values(dark).some((v) => v < 4.5)) process.exitCode = 1;
