import fs from 'node:fs/promises';
const task = await taskSpace(2);
const page = task.page('p1');
const base = 'http://127.0.0.1:8129';
const outDir = 'F:/AI/网站/网站项目/_verify/ns-article-browser-20261125';
const result = { errors: [], views: {} };
async function check(width, height, mobile) {
  await page.goto(base + '/blog/2026-11-25-switch-deals/', { waitUntil: 'load', timeout: 30000 });
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile, screenWidth: width, screenHeight: height });
  await page.waitForFunction(([w,h]) => innerWidth === w && innerHeight === h, [width,height], { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  const before = await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 25));
    }
    const wrap = document.querySelector('.prose .table-wrap');
    const y = wrap.getBoundingClientRect().top + scrollY - 20;
    window.scrollTo({ top: y, behavior: 'instant' });
    await new Promise(r => setTimeout(r, 100));
    if (wrap.scrollWidth > wrap.clientWidth) wrap.scrollTo({ left: wrap.scrollWidth, behavior: 'instant' });
    return {
      viewport: [innerWidth, innerHeight], scrollY,
      table: { top: wrap.getBoundingClientRect().top, width: wrap.clientWidth, scrollWidth: wrap.scrollWidth, left: wrap.scrollLeft, max: wrap.scrollWidth - wrap.clientWidth },
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
      brokenLoadedImages: [...document.images].filter(img => img.getAttribute('src') && img.complete && img.naturalWidth === 0).map(img => img.getAttribute('src')),
      cover: [...document.images].map(img => ({src: img.getAttribute('src'), width: img.naturalWidth, height: img.naturalHeight})).find(x => x.src?.includes('covers/deals')),
    };
  });
  result.views[mobile ? 'mobile' : 'desktop'] = before;
  if (before.viewport[0] !== width || before.viewport[1] !== height) result.errors.push(`${width} 视口未生效`);
  if (before.pageOverflow > 0) result.errors.push(`${width} 页面横向溢出`);
  if (before.brokenLoadedImages.length) result.errors.push(`${width} 存在加载失败图片`);
  if (!before.cover || before.cover.width !== 1200) result.errors.push(`${width} 封面未加载`);
  if (before.scrollY < 1000 || before.table.top > 100) result.errors.push(`${width} 未滚动到表格`);
  if (mobile && before.table.left < before.table.max) result.errors.push('手机表格横滑未到末尾');
  await page.screenshot({ path: outDir + `/${mobile ? 'mobile' : 'desktop'}-article-table.png` });
}
await check(1440,1000,false);
await check(390,844,true);

await page.goto(base + '/c/deals/', { waitUntil: 'load', timeout: 30000 });
const entry = await page.evaluate(() => {
  const a = document.querySelector('a[href*="2026-11-25-switch-deals"]');
  return a ? { href: a.getAttribute('href'), text: a.textContent.trim() } : null;
});
if (!entry) result.errors.push('好价情报页缺少文章入口');
else {
  await page.goto(new URL(entry.href, base + '/c/deals/').href, { waitUntil: 'load', timeout: 30000 });
  const actual = await page.evaluate(() => location.pathname);
  if (!actual.includes('/blog/2026-11-25-switch-deals/')) result.errors.push('好价情报入口打开地址错误');
  result.entry = { ...entry, actual };
}
result.summary = result.errors.length ? 'FAIL' : 'PASS';
await fs.writeFile(outDir + '/report.json', JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify({ taskSpaceId: task.spaceId, summary: result.summary, errors: result.errors, views: result.views, entry: result.entry }, null, 2));
