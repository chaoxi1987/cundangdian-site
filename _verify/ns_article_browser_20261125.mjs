import fs from 'node:fs/promises';

const base = 'http://127.0.0.1:8129';
const outDir = 'F:/AI/网站/网站项目/_verify/ns-article-browser-20261125';
await fs.mkdir(outDir, { recursive: true });
const task = await taskSpace('NS 好价文章桌面与手机验收');
const page = task.page('p1');
const report = { errors: [], desktop: {}, mobile: {}, entries: {} };

async function metrics(width, height, isMobile) {
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: isMobile, screenWidth: width, screenHeight: height,
  });
  await page.reload({ waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height], { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
}

async function inspect(url, name) {
  await page.goto(base + url, { waitUntil: 'load', timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate((name) => {
    const text = document.body.innerText;
    return {
      name,
      title: document.title,
      width: innerWidth,
      docWidth: document.documentElement.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
      hasTitle: text.includes('NS 好价：卡带 16 款、数字版 32 款'),
      hasExpiredNotice: text.includes('如果是 11 月 25 日之后阅读'),
      hasExpiredLabels: text.includes('已截止') && text.includes('当日截止'),
      tables: [...document.querySelectorAll('.prose table')].map((table) => {
        const wrap = table.closest('.table-wrap');
        return {
          rows: table.tBodies[0]?.rows.length ?? 0,
          headers: [...table.querySelectorAll('thead th')].map(x => x.textContent.trim()),
          wrapWidth: wrap?.clientWidth,
          scrollWidth: wrap?.scrollWidth,
          horizontallyScrollable: wrap ? wrap.scrollWidth > wrap.clientWidth : false,
          text: table.innerText.slice(0, 200),
        };
      }),
      brokenImages: [...document.images].filter(img => !img.complete || img.naturalWidth === 0).map(img => img.src),
      cover: [...document.images].map(img => ({ src: img.getAttribute('src'), width: img.naturalWidth, height: img.naturalHeight })).find(x => x.src?.includes('covers/deals')) || null,
      articleLinks: [...document.querySelectorAll('article a[href*="2026-11-25-switch-deals"]')].map(a => ({ text: a.textContent.trim(), href: a.getAttribute('href') })),
      matchingLinks: [...document.querySelectorAll('a[href*="2026-11-25-switch-deals"]')].map(a => ({ text: a.textContent.trim().replace(/\s+/g, ' '), href: a.getAttribute('href') })),
      fontLoaded: document.fonts.check('16px FusionPixel'),
    };
  }, name);
}

await metrics(1440, 1000, false);
report.desktop.article = await inspect('/blog/2026-11-25-switch-deals/', 'article');
await page.screenshot({ path: outDir + '/desktop-article-top.png' });
await page.evaluate(() => document.querySelectorAll('.prose .table-wrap')[0]?.scrollIntoView({ block: 'start' }));
await page.screenshot({ path: outDir + '/desktop-article-table.png' });
report.desktop.category = await inspect('/blog/c/deals/', 'category');
report.desktop.deals = await inspect('/c/deals/', 'deals');
report.desktop.home = await inspect('/', 'home');
await page.goto(base + '/', { waitUntil: 'load', timeout: 30000 });
await page.evaluate(() => {
  const a = [...document.querySelectorAll('a[href*="2026-11-25-switch-deals"]')][0];
  a?.scrollIntoView({ block: 'center' });
});
await page.screenshot({ path: outDir + '/desktop-home-entry.png' });

await metrics(390, 844, true);
report.mobile.article = await inspect('/blog/2026-11-25-switch-deals/', 'article');
await page.screenshot({ path: outDir + '/mobile-article-top.png' });
await page.evaluate(() => document.querySelectorAll('.prose .table-wrap')[0]?.scrollIntoView({ block: 'start' }));
await page.screenshot({ path: outDir + '/mobile-article-table.png' });
const mobileScroll = await page.evaluate(() => {
  const wrap = document.querySelector('.prose .table-wrap');
  wrap?.scrollTo({ left: wrap.scrollWidth });
  return wrap ? { left: wrap.scrollLeft, max: wrap.scrollWidth - wrap.clientWidth, pageOverflow: document.documentElement.scrollWidth - innerWidth } : null;
});
report.mobile.tableScroll = mobileScroll;
report.mobile.category = await inspect('/blog/c/deals/', 'category');
report.mobile.deals = await inspect('/c/deals/', 'deals');
report.mobile.home = await inspect('/', 'home');

const article = report.desktop.article;
if (article.docWidth !== 1440) report.errors.push('桌面文章页横向溢出');
if (article.tables.length !== 3) report.errors.push('文章表格数量不是 3');
if (article.tables.map(t => t.rows).join(',') !== '16,16,18') report.errors.push('三张表行数不是 16/16/18');
if (!article.hasExpiredNotice || !article.hasExpiredLabels) report.errors.push('截止状态提示缺失');
if (!article.cover || article.cover.width === 0) report.errors.push('分类兜底封面未加载');
if (article.brokenImages.length) report.errors.push('文章存在破图');
if (report.mobile.article.docWidth !== 390) report.errors.push('手机文章页横向溢出');
if (report.mobile.article.tables.some(t => !t.horizontallyScrollable)) report.errors.push('手机表格不能横滑');
if (!report.mobile.tableScroll || report.mobile.tableScroll.left < report.mobile.tableScroll.max) report.errors.push('手机表格横滑未生效');
for (const [group, pages] of Object.entries({ desktop: report.desktop, mobile: report.mobile })) {
  for (const [key, val] of Object.entries(pages)) {
    if (!val || key === 'tableScroll') continue;
    if (!val.matchingLinks.length) report.errors.push(`${group}.${key} 缺少新文章入口`);
  }
}

report.summary = report.errors.length ? 'FAIL' : 'PASS';
await fs.writeFile(outDir + '/report.json', JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ taskSpaceId: task.spaceId, summary: report.summary, errors: report.errors, report: outDir + '/report.json' }, null, 2));
