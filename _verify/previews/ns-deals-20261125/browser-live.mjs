import { writeFile } from 'node:fs/promises';

const url = 'https://www.cundangdian.com/blog/2026-11-25-switch-deals/';
const outDir = 'F:/AI/网站/网站项目/_verify/previews/ns-deals-20261125';
const goalName = 'verify live NS deals release 20261125';
const existing = (await listTaskSpaces()).find((space) => space.name === goalName);
const task = existing ? await taskSpace(existing.id) : await taskSpace(goalName);
const page = task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride', {
  width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false,
  screenWidth: 1440, screenHeight: 1000,
});
await page.goto(url, { timeout: 60000 });
await page.waitForLoadState('load');
await page.waitForFunction(() => document.fonts && document.fonts.status === 'loaded', undefined, { timeout: 30000 });

async function inspect() {
  return page.evaluate(() => {
    const cover = document.querySelector('.page-hero__cover img, .post-cover img, article img');
    const tables = [...document.querySelectorAll('table.deal-table')].map((table) => {
      const wrap = table.closest('.deal-table-wrap');
      const price = table.querySelector('tbody .price-main');
      const wr = wrap.getBoundingClientRect();
      const pr = price.getBoundingClientRect();
      return {
        rows: table.tBodies[0].rows.length,
        tags: table.querySelectorAll('.tag').length,
        expired: table.querySelectorAll('tr.is-expired').length,
        ending: table.querySelectorAll('tr.is-ending').length,
        clientWidth: wrap.clientWidth,
        scrollWidth: wrap.scrollWidth,
        priceFullyVisible: pr.left >= wr.left && pr.right <= wr.right,
        priceRight: Math.round(pr.right),
        wrapRight: Math.round(wr.right),
      };
    });
    const title = document.querySelector('.page-hero__title');
    const prose = document.querySelector('.prose');
    const css = [...document.querySelectorAll('link[rel="stylesheet"]')].map((x) => x.href);
    return {
      url: location.href,
      title: document.title,
      canonical: document.querySelector('link[rel="canonical"]')?.href || '',
      h1: title?.textContent.trim() || '',
      h1Font: title ? getComputedStyle(title).fontFamily : '',
      proseFontSize: prose ? getComputedStyle(prose).fontSize : '',
      proseLineHeight: prose ? getComputedStyle(prose).lineHeight : '',
      cover: cover ? {
        src: cover.currentSrc || cover.src,
        naturalWidth: cover.naturalWidth,
        naturalHeight: cover.naturalHeight,
        complete: cover.complete,
        ratio: cover.naturalWidth / cover.naturalHeight,
      } : null,
      tables,
      mobileSubline: document.querySelectorAll('.deal-table .mobile-subline').length,
      brokenImages: [...document.images].filter((x) => x.getAttribute('src') && (!x.complete || x.naturalWidth === 0)).map((x) => x.src),
      pageOverflow: document.documentElement.scrollWidth > innerWidth,
      viewport: { width: innerWidth, height: innerHeight },
      resourceVersion: css.find((x) => x.includes('site.css')) || '',
    };
  });
}

await page.evaluate(() => scrollTo(0, 0));
await page.screenshot({ path: `${outDir}/live-desktop-top.png` });
const desktop = await inspect();
await page.evaluate(() => document.querySelector('table.deal-table')?.scrollIntoView({ block: 'center' }));
await page.screenshot({ path: `${outDir}/live-desktop-table.png` });

await page.cdp('Emulation.setDeviceMetricsOverride', {
  width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
  screenWidth: 390, screenHeight: 844,
});
await page.waitForFunction(() => innerWidth === 390);
await page.evaluate(() => scrollTo(0, 0));
await page.screenshot({ path: `${outDir}/live-mobile-top.png` });
const mobile = await inspect();
await page.evaluate(() => document.querySelector('table.deal-table')?.scrollIntoView({ block: 'center' }));
await page.screenshot({ path: `${outDir}/live-mobile-table.png` });

const report = { checkedAt: new Date().toISOString(), desktop, mobile };
await writeFile(`${outDir}/live-browser-report.json`, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ taskSpaceId: task.spaceId, page: page.label, report }, null, 2));
