import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
const require = createRequire(import.meta.url);
const ROOT = 'F:/AI/网站/网站项目';
const SHOTS = ROOT + '/_verify/previews/ui-refresh-20261127';
const BASE = 'http://127.0.0.1:4173/';
const task = await taskSpace('存档点 UI 收口验收 2026-11-27');
const page = task.page('p1');
const report = { checks: {}, screenshots: [] };
function check(name, pass, detail) {
  report.checks[name] = { pass: !!pass, detail };
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ': ' + JSON.stringify(detail));
}
async function viewport(width, height, mobile = false) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
}
async function go(url, width, height, mobile = false) {
  await viewport(width, height, mobile);
  await page.goto(/^https?:/.test(url) ? url : BASE + url, { timeout: 30000 });
  await viewport(width, height, mobile);
  await page.waitForFunction(w => innerWidth === w, width, { timeout: 10000 });
  await page.waitForTimeout(250);
}
async function clickStable(selector) {
  const point = await page.evaluate(sel => {
    const el = document.querySelector(sel), r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
  await page.mouse.click(point.x, point.y);
}
function overlaps(a, b) {
  return a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
}
async function shot(name) {
  const file = SHOTS + '/' + name + '.png';
  try {
    await page.screenshot({ path: file });
    report.screenshots.push(file);
    console.log('SHOT ' + file);
  } catch (error) {
    console.log('SHOT_UNAVAILABLE ' + name + ': ' + error.message);
  }
}
async function metrics(selectors) {
  return page.evaluate(sels => {
    const out = {};
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) { out[sel] = null; continue; }
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      out[sel] = { x:r.x, y:r.y, width:r.width, height:r.height, right:r.right, bottom:r.bottom,
        font:cs.fontSize, lineHeight:cs.lineHeight, display:cs.display, color:cs.color, background:cs.backgroundColor };
    }
    out.viewport = { width:innerWidth, height:innerHeight, scrollWidth:document.documentElement.scrollWidth, scrollHeight:document.documentElement.scrollHeight };
    return out;
  }, selectors);
}

// 桌面首页：开机状态与搜索主操作。
await go('index.html', 1440, 1000);
await shot('desktop-home');
const homeD = await metrics(['.hero-topline','.home-hero__title','.searchbar__modes','.boot-ready','.clockbox','.searchbar input']);
check('desktop home no horizontal overflow', homeD.viewport.scrollWidth <= homeD.viewport.width, homeD.viewport);
check('desktop hero title 34px', homeD['.home-hero__title']?.font === '34px', homeD['.home-hero__title']);
check('desktop title and search modes do not overlap', !overlaps(homeD['.home-hero__title'], homeD['.searchbar__modes']), [homeD['.home-hero__title'],homeD['.searchbar__modes']]);
check('desktop boot status visible', homeD['.boot-ready']?.display !== 'none' && homeD['.boot-ready']?.width > 0, homeD['.boot-ready']);

// 分类书架。
await go('c/retro/index.html', 1440, 1000);
await shot('desktop-category');
const shelf = await metrics(['.category-hero__head','.category-shelf','.page-hero__title']);
check('category shelf aligned with title', shelf['.category-shelf'] && shelf['.page-hero__title'] && shelf['.category-shelf'].y < shelf['.page-hero__title'].bottom, shelf);

// 文章分类顶栏当前态。
await go('blog/c/deals/index.html', 1440, 1000);
const nav = await page.evaluate(() => [...document.querySelectorAll('.tabs a[aria-current="page"]')].map(a => ({text:a.textContent.trim(), cls:a.className})));
check('article category highlights only blog', nav.length === 1 && nav[0].cls.includes('tab--blog'), nav);

// 桌面文章阅读轨道。
await go('blog/2026-11-27-switch-black-friday-deals/index.html', 1440, 1000);
const postD = await metrics(['.post-layout','.post-rail','.post-prose','.post-prose > p','.post-prose .deal-table-wrap','.post-prose table']);
check('desktop post no horizontal overflow', postD.viewport.scrollWidth <= postD.viewport.width, postD.viewport);
check('desktop reading rail and panel aligned', Math.abs(postD['.post-rail'].y-postD['.post-prose'].y) < 2, [postD['.post-rail'],postD['.post-prose']]);
check('desktop paragraph width <=720', postD['.post-prose > p'].width <= 721, postD['.post-prose > p']);
check('desktop wide table breaks out of text column', postD['.post-prose .deal-table-wrap'].width > postD['.post-prose > p'].width && postD['.post-prose .deal-table-wrap'].width <= 960 && postD.viewport.scrollWidth <= postD.viewport.width, postD['.post-prose .deal-table-wrap']);
await shot('desktop-post');
await page.evaluate(() => document.querySelector('.post-layout').scrollIntoView({ behavior: 'instant', block: 'start' }));
await page.waitForTimeout(150);
await shot('desktop-post-reading');
await clickStable('.post-toc__list li:nth-child(2) a');
await page.waitForFunction(() => {
  const link = document.querySelector('[data-toc-link][aria-current="true"]');
  const pct = Number.parseInt(document.getElementById('post-progress-num')?.textContent || '0', 10);
  let hash = location.hash; try { hash = decodeURIComponent(hash); } catch (e) {}
  return link && hash === link.getAttribute('href') && scrollY > 2000 && pct > 0;
}, null, { timeout: 10000 });
const toc = await page.evaluate(() => ({hash:decodeURIComponent(location.hash), y:scrollY, current:document.querySelector('[data-toc-link][aria-current="true"]')?.getAttribute('href'), progress:document.getElementById('post-progress-num')?.textContent, aria:document.getElementById('post-progress')?.getAttribute('aria-valuenow')}));
check('desktop toc click jumps and updates progress', toc.current === toc.hash && Number.parseInt(toc.progress)>0 && toc.aria === String(Number.parseInt(toc.progress)), toc);
const postNavAfterToc = await page.evaluate(() => [...document.querySelectorAll('.tabs a[aria-current="page"]')].map(a => ({text:a.textContent.trim(), cls:a.className})));
check('desktop toc jump keeps only blog tab current', postNavAfterToc.length === 1 && postNavAfterToc[0].cls.includes('tab--blog'), postNavAfterToc);
await page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
await page.waitForFunction(() => document.getElementById('post-progress-num')?.textContent === '100%', null, { timeout: 10000 });
const endProgress = await page.evaluate(() => document.getElementById('post-progress-num')?.textContent);
check('desktop reading progress reaches 100', endProgress === '100%', endProgress);

// 手机首页与页尾。
await go('index.html', 390, 844, true);
await shot('mobile-home');
const homeM = await metrics(['.hero-topline','.home-hero__title','.searchbar__modes','.bottombar','.pagefoot__meta']);
check('mobile home no horizontal overflow', homeM.viewport.scrollWidth === 390, homeM.viewport);
check('mobile title and modes do not overlap', !overlaps(homeM['.home-hero__title'], homeM['.searchbar__modes']), [homeM['.home-hero__title'],homeM['.searchbar__modes']]);
await page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
await page.waitForTimeout(500);
const footerM = await page.evaluate(() => {
  const bar=document.querySelector('.bottombar'); if(!bar) return {noBar:true};
  const b=bar.getBoundingClientRect();
  const hits=[...document.querySelectorAll('.pagefoot a,.pagefoot button,.pagefoot p')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.height&&r.bottom>b.top+1&&r.top<b.bottom-1;}).map(el=>({text:el.textContent.trim().slice(0,30),rect:el.getBoundingClientRect().toJSON()}));
  return {bar:b.toJSON(),hits,last:document.querySelector('.pagefoot__meta').getBoundingClientRect().toJSON()};
});
check('mobile footer clears fixed bottom bar', footerM.hits?.length === 0, footerM);

// 手机文章：默认收起目录、表内横滑、锚点与页尾。
await go('blog/2026-11-27-switch-black-friday-deals/index.html', 390, 844, true);
const postM = await metrics(['.post-layout','.post-rail','.post-toc','.post-prose','.post-prose > p','.post-prose .deal-table-wrap','.bottombar']);
const mobileState = await page.evaluate(() => ({tocOpen:document.querySelector('.post-toc').open, docWidth:document.documentElement.scrollWidth, wrap:{client:document.querySelector('.post-prose .deal-table-wrap').clientWidth,scroll:document.querySelector('.post-prose .deal-table-wrap').scrollWidth}}));
check('mobile post no horizontal overflow', mobileState.docWidth === 390, mobileState);
check('mobile toc defaults closed', mobileState.tocOpen === false, mobileState.tocOpen);
check('mobile table scrolls only inside wrapper', mobileState.wrap.scroll > mobileState.wrap.client && mobileState.wrap.client <= 390, mobileState.wrap);
await page.click('loc=css:.post-toc > summary');
await page.waitForFunction(() => document.querySelector('.post-toc').open);
await shot('mobile-post-toc');
await page.evaluate(() => document.querySelector('.post-toc__list').scrollIntoView({ behavior: 'instant', block: 'center' }));
await page.waitForTimeout(100);
await clickStable('.post-toc__list li:nth-child(2) a');
await page.waitForFunction(() => {
  const link = document.querySelector('[data-toc-link][aria-current="true"]');
  const heading = link && document.getElementById(link.getAttribute('href').slice(1));
  let hash = location.hash; try { hash = decodeURIComponent(hash); } catch (e) {}
  return link && hash === link.getAttribute('href') && !document.querySelector('.post-toc').open
    && heading && heading.getBoundingClientRect().top > 40 && heading.getBoundingClientRect().top < 240
    && Number.parseInt(document.getElementById('post-progress-num')?.textContent || '0', 10) > 0;
}, null, { timeout: 10000 });
const tocM = await page.evaluate(() => ({hash:decodeURIComponent(location.hash),open:document.querySelector('.post-toc').open,current:document.querySelector('[data-toc-link][aria-current="true"]')?.getAttribute('href'),progress:document.getElementById('post-progress-num')?.textContent}));
check('mobile toc jump closes menu and updates current', tocM.open === false && tocM.current === tocM.hash && Number.parseInt(tocM.progress)>0, tocM);
await page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
await page.waitForTimeout(400);
const footerPost = await page.evaluate(() => {const bar=document.querySelector('.bottombar').getBoundingClientRect();return [...document.querySelectorAll('.pagefoot a,.pagefoot button,.pagefoot p')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.height&&r.bottom>bar.top+1&&r.top<bar.bottom-1;}).map(el=>el.textContent.trim().slice(0,30));});
check('mobile article footer clears bottom bar', footerPost.length === 0, footerPost);

// 无脚本时目录仍展开、锚点仍可跳转。
const p2 = await task.newPage();
await p2.cdp('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
await p2.cdp('Emulation.setScriptExecutionDisabled', {value:true});
await p2.goto(BASE+'blog/2026-11-27-switch-black-friday-deals/index.html');
await p2.cdp('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
const nojs = await p2.evaluate(() => ({open:document.querySelector('.post-toc').open,links:document.querySelectorAll('[data-toc-link]').length,first:document.querySelector('[data-toc-link]')?.getAttribute('href'),id:document.querySelector('.post-prose h2')?.id}));
check('no-JS article keeps usable static toc', nojs.open === true && nojs.links > 0 && nojs.first === '#'+nojs.id, nojs);
await p2.cdp('Emulation.setScriptExecutionDisabled', {value:false});

// 推荐横轨：用构建器临时注入 3 条推广，在临时 HTTP 页正常导航。
// 不写 data/config.json、不改 dist；避免 document.write 导致外部脚本与媒体查询失真。
function walk(d,b,a){for(const n of fs.readdirSync(d)){if(n==='dist'||n==='.git')continue;const f=path.join(d,n),r=b?b+'/'+n:n,st=fs.statSync(f);if(st.isDirectory())walk(f,r,a);else a[r]=/\.(woff2?|png|jpe?g|gif|webp|ico)$/i.test(n)?new Uint8Array(fs.readFileSync(f)):fs.readFileSync(f,'utf8');}return a;}
const src=walk(ROOT,'',{});
const cfg=JSON.parse(src['data/config.json']);
cfg.promos=[1,2,3].map(i=>({url:'https://example.com/'+i,name:'测试推荐卡 '+i,promo:false}));
src['data/config.json']=JSON.stringify(cfg);
const built=require(ROOT+'/tools/build.js').build(src);
const promo=built.outputs.find(o=>o.path==='index.html').text.replace('<head>','<head><base href="'+BASE+'">');
const promoServer=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(promo);});
await new Promise(resolve=>promoServer.listen(0,'127.0.0.1',resolve));
try {
  await go('http://127.0.0.1:'+promoServer.address().port+'/',390,844,true);
  await page.waitForSelector('[data-rec-rail] [data-rec-next]');
  await page.waitForTimeout(300);
  const rec0=await page.evaluate(()=>({count:document.querySelector('[data-rec-count]').textContent,prev:document.querySelector('[data-rec-prev]').disabled,next:document.querySelector('[data-rec-next]').disabled,left:document.querySelector('[data-rec-scroll]').scrollLeft,client:document.querySelector('[data-rec-scroll]').clientWidth,scroll:document.querySelector('[data-rec-scroll]').scrollWidth}));
  check('recommendation rail initial state', rec0.count==='1 / 3'&&rec0.prev===true&&rec0.next===false&&rec0.scroll>rec0.client,rec0);
  await page.click('[data-rec-next]');
  await page.waitForFunction(()=>document.querySelector('[data-rec-count]').textContent==='2 / 3',null,{timeout:10000});
  const rec1=await page.evaluate(()=>({count:document.querySelector('[data-rec-count]').textContent,prev:document.querySelector('[data-rec-prev]').disabled,next:document.querySelector('[data-rec-next]').disabled,left:document.querySelector('[data-rec-scroll]').scrollLeft}));
  check('recommendation next moves one card', rec1.count==='2 / 3'&&rec1.prev===false&&rec1.left>0,rec1);
  await page.focus('[data-rec-scroll]');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>document.querySelector('[data-rec-count]').textContent==='3 / 3',null,{timeout:10000});
  const rec2=await page.evaluate(()=>({count:document.querySelector('[data-rec-count]').textContent,prev:document.querySelector('[data-rec-prev]').disabled,next:document.querySelector('[data-rec-next]').disabled,left:document.querySelector('[data-rec-scroll]').scrollLeft}));
  check('recommendation keyboard reaches end', rec2.count==='3 / 3'&&rec2.next===true,rec2);
  await shot('mobile-recommendation-rail');
} finally {
  await new Promise(resolve=>promoServer.close(resolve));
}

// 四套暗色侧栏标题真实计算对比度。
await go('index.html',1440,1000);
const contrasts=[];
for (const palette of ['indigo','candy','teal','mustard']) {
  const c=await page.evaluate(p=>{
    document.documentElement.setAttribute('data-theme','dark');document.documentElement.setAttribute('data-palette',p);
    const toRgb=color=>{const cv=document.createElement('canvas');cv.width=cv.height=1;const x=cv.getContext('2d');x.fillStyle=color;x.fillRect(0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3);};
    const lum=rgb=>rgb.map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    return [...document.querySelectorAll('.side-block > .label-tab')].map(el=>{const cs=getComputedStyle(el),a=lum(toRgb(cs.backgroundColor)),b=lum(toRgb(cs.color));return {text:el.textContent.trim(),fg:cs.color,bg:cs.backgroundColor,ratio:+((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2)};});
  },palette);
  const min=Math.min(...c.map(x=>x.ratio)); contrasts.push({palette,min,items:c});
  check('dark '+palette+' sidebar contrast >=4.5',min>=4.5,{min,items:c});
  if(palette==='indigo'||palette==='teal'||palette==='mustard') await shot('desktop-home-dark-'+palette);
}
report.contrasts=contrasts;
fs.writeFileSync(SHOTS+'/ui-refresh-report.json',JSON.stringify(report,null,2));
console.log('REPORT '+SHOTS+'/ui-refresh-report.json');
console.log('SUMMARY '+JSON.stringify({passed:Object.values(report.checks).filter(x=>x.pass).length,failed:Object.values(report.checks).filter(x=>!x.pass).length,taskSpaceId:task.spaceId}));
await task.finish({keep:[]});
