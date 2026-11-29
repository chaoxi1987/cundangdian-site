import fs from 'node:fs/promises';
const task = await taskSpace(2);
const page = task.page('p1');
const base = 'http://127.0.0.1:8129';
const outDir = 'F:/AI/网站/网站项目/_verify/ns-article-browser-20261125';
const result = { errors: [], visual: {} };

async function setViewport(width, height, mobile) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile, screenWidth: width, screenHeight: height });
  await page.reload({ waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(([w]) => innerWidth === w, [width], { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
}
async function tableScroll(mobile) {
  await page.goto(base + '/blog/2026-11-25-switch-deals/', { waitUntil: 'load', timeout: 30000 });
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 30));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(300);
  const loaded = await page.evaluate(() => [...document.images].map(img => ({ src: img.getAttribute('src'), complete: img.complete, width: img.naturalWidth, height: img.naturalHeight, loading: img.loading })));
  if (loaded.filter(x => x.src && x.complete && x.width === 0).length) result.errors.push('文章存在已加载但失败的图片');
  const cover = loaded.find(x => x.src?.includes('covers/deals'));
  if (!cover || cover.width !== 1200 || cover.height !== 675) result.errors.push('兜底封面尺寸或加载异常');
  const table = await page.evaluate(async () => {
    const wrap = document.querySelector('.prose .table-wrap');
    const y = wrap.getBoundingClientRect().top + scrollY - 20;
    window.scrollTo(0, y);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (wrap.scrollWidth > wrap.clientWidth) wrap.scrollTo({ left: wrap.scrollWidth });
    return { scrollY, top: wrap.getBoundingClientRect().top, wrapWidth: wrap.clientWidth, scrollWidth: wrap.scrollWidth, left: wrap.scrollLeft, max: wrap.scrollWidth - wrap.clientWidth, pageOverflow: document.documentElement.scrollWidth - innerWidth };
  });
  result.visual[mobile ? 'mobile' : 'desktop'] = { loadedImages: loaded, table };
  if (table.pageOverflow > 0) result.errors.push(`${mobile ? '手机' : '桌面'}页面横向溢出`);
  if (mobile && table.left < table.max) result.errors.push('手机表格未横滑到末尾');
}
await setViewport(1440, 1000, false);
await tableScroll(false);
await page.screenshot({ path: outDir + '/desktop-article-table.png' });
await setViewport(390, 844, true);
await tableScroll(true);
await page.screenshot({ path: outDir + '/mobile-article-table.png' });

// 验证入口链接本身可打开，避免只检查 href 文本。
await page.goto(base + '/c/deals/', { waitUntil: 'load', timeout: 30000 });
const href = await page.evaluate(() => document.querySelector('a[href*="2026-11-25-switch-deals"]')?.getAttribute('href'));
if (!href) result.errors.push('好价情报页缺少文章入口');
else {
  await page.goto(new URL(href, base + '/c/deals/').href, { waitUntil: 'load', timeout: 30000 });
  if (!page.url().includes('/blog/2026-11-25-switch-deals/')) result.errors.push('好价情报入口打开地址错误');
}
result.summary = result.errors.length ? 'FAIL' : 'PASS';
await fs.writeFile(outDir + '/report-round2.json', JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify({ taskSpaceId: task.spaceId, summary: result.summary, errors: result.errors, visual: result.visual }, null, 2));
