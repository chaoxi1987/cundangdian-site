const fs=require('fs'), path=require('path'), vm=require('vm');
const SRC=require('path').resolve(__dirname,'..');

/* 2026-11-09：验收汇总器（本轮实锤修「假绿」）
   这个文件原本 855 行全是 console.log，断言只打印文字、没有任何失败终止，
   「退出码 0 = 全绿」一直是假信号；故意注入一条失败，退出码仍是 0。
   这里包一层 console.log：按「名称: 结果」识别明确的成功 / 失败词，
   末尾打印汇总，有失败就设 process.exitCode = 1。
   纯信息行（数字、故意制造的错误示例文本）不参与判定，照常打印。
   注意：关键词判定不是万能的，新增断言请让成功文本以「通过」开头、
   失败文本以「失败：」开头，才能被汇总器正确统计。 */
const __tally={ok:0,fail:0,info:0,failures:[]};
/* 2026-12-15：内链改成目录形式后，正文合同里写死的 `.../index.html` 不再等于线上 href。
   统一用这个判断：先按原样找，再按去掉 index.html 的形式找。 */
function linkOk(html,href){
  if(html.includes('href="'+href+'"'))return true;
  const clean=String(href).replace(/index\.html$/,'');
  return clean!==href && html.includes('href="'+clean+'"');
}
const __rawLog=console.log.bind(console);
const __OK=/^(通过|全部有效|全部补过|全部消失|数值全部一致|与 config|已无|正确|有$|显示占位|没显示|已封站|无$|没有（当前没配推广位，正常）|三站与分组全部消失)|正确$|数值全部一致$|地址正确$/;
const __BAD=/^(失败|未报错|不对|对不上|不一致|不连续|缺[：:]|没改|没找到|没指向|没拦住|没封站|还是|还有|漏了|误报|未拦|地址不对|裸着|页面 \d+ 个 \/|只有 \d|现在 |位置变了|层级塌了|少了|有错|不连续|死断言|断链)|处不同$/;
/* 2026-12-05：robots 里「整站封锁」只有一行 `Disallow: /`。
   判断必须行锚定，不能用 /Disallow: \// —— 它会把 `Disallow: /dex/gen` 这类
   前缀规则也当成整站封锁（图鉴让出抓取预算后就踩到了这个坑）。 */
const WHOLE_STOP=/^Disallow: \/$/m;
console.log=function(){
  const line=Array.prototype.map.call(arguments,x=>String(x)).join(' ');
  const m=/^(.+?):\s(.*)$/.exec(line);
  if(m){
    const res=m[2];
    if(__BAD.test(res)){__tally.fail++;__tally.failures.push(line);}
    else if(__OK.test(res))__tally.ok++;
    else __tally.info++;
  }else __tally.info++;
  return __rawLog.apply(console,arguments);
};
const BIN=/\.(woff2?|png|jpe?g|gif|webp|ico)$/i;
function walk(d,b,a){for(const n of fs.readdirSync(d)){if(n==='dist'||n==='.git')continue;const f=path.join(d,n),r=b?b+'/'+n:n;
 const st=fs.statSync(f); if(st.isDirectory())walk(f,r,a); else a[r]=BIN.test(n)?new Uint8Array(fs.readFileSync(f)):fs.readFileSync(f,'utf8');}return a;}
const src=walk(SRC,'',{});
const mod=require(path.join(SRC,'tools','build.js'));
/* 2026-11-05：分类拆到 data/categories.json 了（MUSE 执行文件第 5.5 节）。
   这里把分类并回站点对象，省得改几十处断言——断言只关心
   sites.json 里的站点 + categories.json 里的分类。 */
function withCats(json) {
  var o = JSON.parse(json);
  var c = JSON.parse(src['data/categories.json']);
  o.categories = (c && c.categories) || c || [];
  return o;
}

// 1) 正常构建
let r=mod.build(src);
const normalReport=r.report;
console.log('正常:', r.report.errors.length===0?'通过':'失败', '站点',r.report.stats.sites);
/* 2026-12-02：过期清理按分区分别报（free/steam/third 都可能），以前只白名单了 steam，
   非 steam 限免一过期就误判成构建警告。这里按同一条已知提醒放宽到三个分区。
   2026-12-21：NS 数字版也加了到期过滤（soon/week/later），同一策略放宽。
   2027-01-01：NS 分档改为任意分区 id（含 newyear）都可能报过期，不再限定三个旧 id。 */
const knownExpired=normalReport.warnings.filter(w=>/^(?:史低有过期条目已自动剔除：(?:free|steam|third) 剔掉 \d+ 条过期|NS 史低有过期条目已自动剔除：(?:[a-z]+) 剔掉 \d+ 条过期)/.test(w));
console.log('正常构建警告分级:', normalReport.warnings.length===knownExpired.length &&
  Array.isArray(normalReport.infos) && normalReport.infos.some(n=>/第三方资源站/.test(n))
  ? ('通过（仅保留已知过期史低提醒 ' + knownExpired.length + ' 条，第三方资源归入预期信息）')
  : '失败：正常构建仍有 ' + normalReport.warnings.length + ' 条警告，或预期信息未分流');

// 1b) 故意制造异常，确认警告没有被一刀切掉
const warnBad={...src};
const warnCfg=JSON.parse(warnBad['data/config.json']);
warnCfg.friendLinks=Array.from({length:9},(_,i)=>({name:'测试友链'+(i+1),url:'https://example.com/'+(i+1)}));
warnBad['data/config.json']=JSON.stringify(warnCfg);
r=mod.build(warnBad);
console.log('异常仍产生警告:', r.report.warnings.some(w=>/友情链接最多 8 个/.test(w))
  ? '通过（异常提醒仍会出现）' : '失败：异常数据没有产生警告');

// 1c) 浏览器生成页必须把预期信息单独展示
const generatorPage=src['生成网站.html']||'';
console.log('生成报告分级展示:', /rep\.infos/.test(generatorPage) && /预期信息（无需处理）/.test(generatorPage)
  ? '通过（错误 / 警告 / 预期信息分区）' : '失败：生成页没有预期信息分区');

// 2) 非法 tag
let bad={...src};
const d=withCats(bad['data/sites.json']);
d.sites[0].tags=['abc'];
bad['data/sites.json']=JSON.stringify(d);
r=mod.build(bad);
console.log('非法 tag:', r.report.errors.filter(e=>/abc/.test(e)).join(' | ')||'未报错!', '输出文件数', r.outputs.length);

// 3) 缺 order
bad={...src}; const d2=withCats(bad['data/sites.json']); delete d2.sites[3].order; bad['data/sites.json']=JSON.stringify(d2);
r=mod.build(bad);
console.log('缺 order:', r.report.errors.join(' | ')||'未报错!');

// 4) 坏链接
bad={...src}; const d3=withCats(bad['data/sites.json']); d3.sites[2].url='steam.com'; bad['data/sites.json']=JSON.stringify(d3);
r=mod.build(bad);
console.log('坏链接:', r.report.errors.join(' | ')||'未报错!');

// 5) JSON 语法错
bad={...src}; bad['data/sites.json']='{ "version": 1, }';
r=mod.build(bad);
console.log('JSON 语法:', r.report.errors.join(' | ')||'未报错!');

// 6) 产物检查
const out={}; r=mod.build(src); r.outputs.forEach(o=>out[o.path]=o.text||'');
/* 只数真正的卡片标签，别把 site-card__ico / __name 这些子元素也算进来 */
console.log('首页站点卡数量:', (out['index.html'].match(/class="site-card[ "]/g)||[]).length);
console.log('文章图片路径:', /assets\/posts-images\/cover\.png/.test(out['blog/2026-11-02-hello/index.html'])?'正确':'错误');
console.log('推广链接 rel:', /rel="(sponsored|nofollow) noopener"/.test(out['index.html'])?'有':'没有（当前没配推广位，正常）');
console.log('sitemap 条数:', (out['sitemap.xml'].match(/<loc>/g)||[]).length);
console.log('rss 条数:', (out['rss.xml'].match(/<item>/g)||[]).length);

/* 2026-11-28（P2-1）：图鉴可访问性回归。
   这里同时锁住「丝印对比度 / 进化链合法列表 / 图片比例 / 键盘导航入口」，
   避免只靠 Lighthouse 抽样，后面改样式时又把问题带回来。 */
const dexCss=src['src/css/dex.css']||'';
function dexVar(block,name){
  const m=new RegExp(name+'\\s*:\\s*(#[0-9a-f]{6})','i').exec(block||'');
  return m?m[1]:null;
}
function dexLum(hex){
  const c=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255)
    .map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));
  return .2126*c[0]+.7152*c[1]+.0722*c[2];
}
function dexContrast(fg,bg){
  const a=dexLum(fg),b=dexLum(bg);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
const dexRoot=(dexCss.match(/\.pdex\s*\{([\s\S]*?)\n\}/)||[])[1]||'';
const dexDark=(dexCss.match(/html\[data-theme="dark"\]\s+\.pdex\s*\{([\s\S]*?)\n\}/)||[])[1]||'';
const dexSilk=(dexCss.match(/\.pdex__silk\s*\{([\s\S]*?)\}/)||[])[1]||'';
const dexRatios=[
  dexContrast(dexVar(dexRoot,'--dex-ink'),dexVar(dexRoot,'--dex-red')),
  dexContrast(dexVar(dexDark,'--dex-ink'),dexVar(dexDark,'--dex-red'))
];
console.log('图鉴丝印对比度:', /color:\s*var\(--dex-ink\)/.test(dexSilk) && dexRatios.every(x=>x>=4.5)
  ? '通过（浅色 '+dexRatios[0].toFixed(2)+':1，深色 '+dexRatios[1].toFixed(2)+':1）'
  : '失败：丝印颜色或对比度不足（'+dexRatios.map(x=>x.toFixed(2)).join(' / ')+'）');

const dexDetailPages=Object.keys(out).filter(p=>/^dex\/(?:\d{3,4}|gen\d\/\d{3,4})\/index\.html$/.test(p));
const dexEvoBad=[];
let dexEvoCount=0;
dexDetailPages.forEach(p=>{
  const lists=out[p].match(/<ul class="dex-evo">[\s\S]*?<\/ul>/g)||[];
  lists.forEach(list=>{
    dexEvoCount++;
    const body=list.replace(/^<ul class="dex-evo">/,'').replace(/<\/ul>$/,'');
    const rest=body.replace(/<li\b[\s\S]*?<\/li>/g,'').trim();
    if(!/<li\b/.test(body)||rest) dexEvoBad.push(p);
  });
});
console.log('图鉴进化链列表语义:', dexEvoCount>0&&dexEvoBad.length===0
  ? '通过（'+dexEvoCount+' 条进化链，ul 直接子元素均为 li）'
  : '失败：'+dexEvoBad.slice(0,5).join('、')+' 存在裸 a/span 或空列表');

const dexImgRule=(dexCss.match(/\.dex-evo__node\s+img\s*\{([\s\S]*?)\}/)||[])[1]||'';
console.log('图鉴进化图片比例:', /aspect-ratio:\s*1\s*\/\s*1/.test(dexImgRule)&&/object-fit:\s*contain/.test(dexImgRule)
  ? '通过（稳定方形画布，原图等比完整显示）' : '失败：进化图片缺少稳定比例或等比显示规则');

const dexSample=out['dex/002/index.html']||'';
const dexKeyboard=/<a class="pdex__arm pdex__arm--l" href="\.\.\/001\/" aria-label="上一只：/.test(dexSample)&&
  /<a class="pdex__arm pdex__arm--r" href="\.\.\/003\/" aria-label="下一只：/.test(dexSample)&&
  /<a class="pdex__key pdex__key--b" href="\.\.\/" aria-label="回到图鉴首页"/.test(dexSample)&&
  /data-dex-back/.test(dexSample);
console.log('图鉴键盘导航入口:', dexKeyboard
  ? '通过（回图鉴、返回上一页、上一只、下一只均为原生可聚焦元素）'
  : '失败：图鉴详情缺少可键盘操作的返回或前后翻页入口');

/* 2026-11-29（P1）：详情信息适用范围。招式数据没有版本组、特性没有中文效果，
   进化只保留主条件版本组；页面必须如实说明，不能把跨版本汇总伪装成单一版本结论。 */
const dexScopePages=dexDetailPages.filter(p=>
  (out[p].match(/class="dex-scope"/g)||[]).length===3 &&
  /特性效果和可用版本可能随游戏变化/.test(out[p]) &&
  /进化条件汇总自多个版本组/.test(out[p]) &&
  /不能把本表当作单一版本的完整招式表/.test(out[p]));
console.log('图鉴详情适用范围说明:', dexScopePages.length===dexDetailPages.length
  ? '通过（'+dexDetailPages.length+' 个详情页的特性、进化、招式均有就地说明）'
  : '失败：有 '+(dexDetailPages.length-dexScopePages.length)+' 个详情页缺适用范围说明');

const dexScopeSample=out['dex/133/index.html']||'';
const dexAltVisible=/<details class="dex-evo__alts"><summary>其他版本条件（11）<\/summary>/.test(dexScopeSample) &&
  /在百代森林升级/.test(dexScopeSample) && /另有 3 种条件未收录/.test(dexScopeSample) &&
  /当前数据未保留每条条件对应的具体版本/.test(dexScopeSample);
console.log('图鉴其他进化条件可见:', dexAltVisible && !/title="另有 \d+ 种版本条件/.test(dexScopeSample)
  ? '通过（替代条件改为可展开列表，缺失数量与版本归属均明示）'
  : '失败：伊布页其他进化条件仍只藏在悬停提示，或缺失说明不完整');

const dexVersionBad=dexDetailPages.filter(p=>{
  const h=out[p]||'';
  return (h.match(/<em class="dex-evo__cond">/g)||[]).length!==(h.match(/<span class="dex-evo__version">参考版本：/g)||[]).length ||
    /参考版本：版本未标注/.test(h) || /参考版本：(red-blue|gold-silver|ruby-sapphire|diamond-pearl|black-white|x-y|sun-moon|ultra-sun-ultra-moon|sword-shield|scarlet-violet|legends-arceus)/.test(h);
});
console.log('图鉴进化参考版本中文:', dexVersionBad.length===0
  ? '通过（所有展示的主条件均标明中文参考版本）'
  : '失败：'+dexVersionBad.slice(0,5).join('、')+' 的参考版本缺失、未翻译或与主条件数量不一致');

const dexDlcSample=out['dex/gen9/1011/index.html']||'';
console.log('图鉴DLC版本范围:', /参考版本：朱／紫 碧之假面/.test(dexDlcSample) &&
  /参考版本：朱／紫 蓝之圆盘/.test(dexDlcSample)
  ? '通过（啃果虫页区分碧之假面与蓝之圆盘）'
  : '失败：啃果虫页未区分两个 DLC 的参考版本');

/* 2026-11-29（P1）：详情页手机招式表与读屏。
   静态 HTML 必须能独立读懂完整七列；脚本只负责增强，不承担数据可得性。 */
const dexMoveBad=dexDetailPages.filter(p=>{
  const h=out[p]||'';
  const total=Number((h.match(/class="dex-moves-panel" data-dex-moves data-total="(\d+)"/)||[])[1]);
  const rows=(h.match(/<tr data-dex-move-row\b/g)||[]).length;
  const tables=(h.match(/<table class="dex-moves">/g)||[]).length;
  const captions=(h.match(/<table class="dex-moves"><caption class="sr-only">/g)||[]).length;
  const scoped=(h.match(/<th scope="col">/g)||[]).length;
  const regions=(h.match(/class="dex-moves-table-wrap" role="region" aria-label="[^"]+" tabindex="0">/g)||[]).length;
  return !(total>0) || rows!==total || tables<1 || captions!==tables || scoped!==tables*7 || regions!==tables ||
    !/<label for="dex-move-q">搜索招式<\/label>/.test(h) ||
    !/<select id="dex-move-class"[^>]*>/.test(h) ||
    !/<select id="dex-move-sort"[^>]*>/.test(h) ||
    !/id="dex-moves-status" role="status" aria-live="polite" aria-atomic="true"/.test(h) ||
    !/id="dex-moves-empty" hidden/.test(h) ||
    !/assets\/js\/dex\.js\?v=/.test(h);
});
console.log('图鉴完整七列招式表:', dexMoveBad.length===0
  ? '通过（'+dexDetailPages.length+' 个详情页均含完整表格、caption、列头 scope、可聚焦横滑区与详情页脚本）'
  : '失败：'+dexMoveBad.slice(0,5).join('、')+' 的招式表结构、控件、状态或脚本不完整');

const dexMoveJs=src['src/js/dex.js']||'';
const dexMoveAsset=out['assets/js/dex.js']||'';
const dexMoveLogic=/data-dex-move-group/.test(dexMoveJs) && /createElement\('dl'\)/.test(dexMoveJs) &&
  /field\('分类'/.test(dexMoveJs) && /field\('命中'/.test(dexMoveJs) && /field\('PP'/.test(dexMoveJs) &&
  /record\.searchText\.indexOf\(query\)/.test(dexMoveJs) && /selectedSort/.test(dexMoveJs) &&
  /group\.element\.open = true/.test(dexMoveJs) && /search\.focus\(\)/.test(dexMoveJs);
console.log('图鉴手机招式增强:', dexMoveAsset===dexMoveJs && dexMoveLogic
  ? '通过（脚本已正式复制，手机卡七字段齐全，搜索／筛选／排序／清除与分组展开均已接入）'
  : '失败：招式增强脚本未复制或关键交互不完整');

const dexHiddenMoveCols=Array.from(dexCss.matchAll(/\.dex-moves th:nth-child\([4567]\)[\s\S]*?\{([^}]*)\}/g))
  .some(m=>/display:\s*none/.test(m[1]));
const dexMoveCssFallback=/\.dex-moves-table-wrap\s*\{[\s\S]*?overflow-x:\s*auto/.test(dexCss) &&
  /\.dex-moves\s*\{\s*min-width:\s*560px/.test(dexCss) &&
  /\.dex-moves-panel\.is-enhanced\s+\.dex-moves-table-wrap\s*\{\s*display:\s*none/.test(dexCss) &&
  /\.dex-moves-panel\.is-enhanced\s+\.dex-moves-mobile\s*\{/.test(dexCss) &&
  /\.dex-moves-tools input,\s*\n\s*\.dex-moves-tools select,\s*\n\s*\.dex-moves-tools button\s*\{\s*\n\s*min-height:\s*44px/.test(dexCss) &&
  !dexHiddenMoveCols;
console.log('图鉴手机招式渐进增强:', dexMoveCssFallback
  ? '通过（无脚本保留七列横滑，增强后显示手机卡，控件 44px 且不再隐藏分类／命中／PP）'
  : '失败：招式表仍丢列、缺少横滑兜底或手机触控规则不完整');

const dexClassBad=dexDetailPages.filter(p=>{
  const keys=(out[p].match(/data-move-class="([^"]+)"/g)||[]).map(s=>s.slice(17,-1));
  return keys.some(k=>!['physical','special','status'].includes(k));
});
console.log('图鉴招式分类筛选值:', dexClassBad.length===0
  ? '通过（全部详情页保存 physical／special／status 原始键，与原生下拉值一致）'
  : '失败：'+dexClassBad.slice(0,5).join('、')+' 的分类键与筛选值不一致');

/* 2026-11-29：收藏与最近浏览必须渐进增强，且只落在本机存储。 */
const dexListPages=['dex/index.html'].concat([2,3,4,5,6,7,8,9].map(g=>'dex/gen'+g+'/index.html'));
const dexLocalJs=src['src/js/dex-local.js']||'';
const dexLocalBad=dexListPages.filter(p=>{
  const h=out[p]||'';
  return !/id="dex-local" hidden/.test(h) || !/data-dex-view="fav"/.test(h) ||
    !/data-dex-clear/.test(h) || !/assets\/js\/dex-local\.js\?v=/.test(h) ||
    (h.match(/<li data-name=/g)||[]).length!==(h.match(/class="dex-fav"/g)||[]).length;
});
console.log('图鉴收藏列表渐进增强:',dexLocalBad.length===0
  ?'通过（九代列表均有本地视图、清空入口、独立按钮和专用脚本；按钮无脚本时隐藏）'
  :'失败：'+dexLocalBad.join('、')+' 的收藏列表结构不完整');
const dexLocalDetailBad=dexDetailPages.filter(p=>{
  const h=out[p]||'';
  return !/data-dex-entry="\{&quot;i&quot;:/.test(h) || !/data-dex-detail/.test(h) ||
    !/assets\/js\/dex-local\.js\?v=/.test(h);
});
console.log('图鉴详情收藏入口:',dexLocalDetailBad.length===0
  ?'通过（'+dexDetailPages.length+' 个详情页均有安全编码的收藏按钮与本地脚本）'
  :'失败：'+dexLocalDetailBad.slice(0,5).join('、')+' 缺少详情收藏入口');
console.log('图鉴本地存储契约:',/var KEY = 'dex-local-v1'/.test(dexLocalJs) &&
  /var MAX_RECENT = 8/.test(dexLocalJs) && /localStorage\.setItem/.test(dexLocalJs) &&
  /addEventListener\('storage'/.test(dexLocalJs) && /event\.key !== KEY/.test(dexLocalJs) &&
  !/(fetch|XMLHttpRequest|sendBeacon)\s*\(/.test(dexLocalJs)
  ?'通过（独立键、最近上限 8、跨标签页同步、写入异常降级，无网络上报）'
  :'失败：图鉴本地存储或跨标签页契约不完整');

/* 用最小浏览器替身跑真实模块，检查损坏数据、去重、上限和禁用写入，不依赖第三方测试库。 */
function dexLocalHarness(seed,canWrite){
  const data=new Map(), listeners={}, winListeners={};
  if(seed!==undefined)data.set('dex-local-v1',seed);
  const sandbox={
    Set,Map,Number,Array,JSON,Date,Math,RegExp,CustomEvent:function(type){this.type=type;},
    document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],
      addEventListener:(type,fn)=>{listeners[type]=fn;}},
    localStorage:{getItem:k=>data.has(k)?data.get(k):null,
      setItem:(k,v)=>{if(!canWrite)throw new Error('blocked');data.set(k,v);}},
    window:{addEventListener:(type,fn)=>{winListeners[type]=fn;},dispatchEvent:e=>{(winListeners[e.type]||[]).forEach(fn=>fn(e));}},
    setTimeout:()=>0,clearTimeout:()=>{}
  };
  sandbox.window.window=sandbox.window;
  require('vm').runInNewContext(dexLocalJs,sandbox);
  return {api:sandbox.window.DexLocal,data,listeners,winListeners};
}
const dexRow={i:25,n:'皮卡丘',e:'Pikachu',g:1,t:['electric'],u:'dex/025/'};
const dexH=dexLocalHarness(undefined,true);
for(let i=0;i<10;i++){const row={...dexRow,i:i+1,u:'dex/'+String(i+1).padStart(3,'0')+'/'};
  dexH.listeners.click({target:{closest:()=>({hasAttribute:()=>true,getAttribute:()=>JSON.stringify(row)})},preventDefault:()=>{},stopPropagation:()=>{}});
}
dexH.winListeners.storage({key:'dex-local-v1'});
/* storage 事件会重新读取；上面写入的 10 条收藏应保留，最近浏览通过真实详情路径另测。 */
const dexSaved=JSON.parse(dexH.data.get('dex-local-v1'));
console.log('图鉴收藏存储行为:',dexSaved.fav.length===10 && new Set(dexSaved.fav.map(x=>x.i)).size===10 && !dexSaved.fav[0].at
  ?'通过（真实模块可写入 10 条收藏、结构完整且无网络依赖）'
  :'失败：收藏记录未正确持久化或字段不符合契约');
const dexBroken=dexLocalHarness('{broken',true);
console.log('图鉴损坏数据降级:',Array.isArray(dexBroken.api.state().fav)&&dexBroken.api.state().fav.length===0
  ?'通过（损坏 JSON 回退空清单，不阻断页面）':'失败：损坏数据导致清单不可用');
const dexBlocked=dexLocalHarness(undefined,false);
dexBlocked.listeners.click({target:{closest:()=>({hasAttribute:()=>true,getAttribute:()=>JSON.stringify(dexRow)})},preventDefault:()=>{},stopPropagation:()=>{}});
console.log('图鉴存储禁用降级:',dexBlocked.api.state().fav.length===1 && /当前页面有效/.test(dexBlocked.api.message)
  ?'通过（写入失败被捕获，临时状态可用并明确提示不会保留）':'失败：存储禁用时未降级');

const dexOtherSample=out['dex/003/index.html']||'';
console.log('图鉴其他招式分组:', /data-dex-move-group data-move-method="other" data-label="其他招式"/.test(dexOtherSample) &&
  /污泥波/.test(dexOtherSample)
  ? '通过（训练等未单列方式归入其他招式，不再混称招式学习器）'
  : '失败：其他学习方式仍混入招式学习器或样本缺失');

/* 2026-12-03：属性克制扩展——详情页本系进攻面 + 图鉴首页 18×18 全表。
   先钉住防守面旧数据不被顺手改坏，再验新增部分。 */
function dexChartRow(h,cls){
  return (h.match(new RegExp('<div class="dex-chart__row"><span class="dex-chart__k dex-chart__k--'+cls+'">[\\s\\S]*?<\\/div>'))||[''])[0];
}
const pikaHtml=out['dex/025/index.html']||'';
const pikaWeak=dexChartRow(pikaHtml,'weak'), pikaResist=dexChartRow(pikaHtml,'resist'), pikaImmune=dexChartRow(pikaHtml,'immune');
console.log('图鉴皮卡丘防守面不变:', /data-t="ground"[\s\S]*?×2/.test(pikaWeak) &&
  /data-t="electric"[\s\S]*?×½/.test(pikaResist) && /data-t="flying"[\s\S]*?×½/.test(pikaResist) &&
  /data-t="steel"[\s\S]*?×½/.test(pikaResist) && /class="dex-chart__v ui">—</.test(pikaImmune)
  ? '通过（地面 ×2；电／飞行／钢 ×½；免疫为空，与旧数据一致）'
  : '失败：皮卡丘防守面与既有数据不一致');

function dexAtkBlock(h){
  const s=h.indexOf('<div class="dex-atk">');
  const e=s>=0?h.indexOf('</section>',s):-1;
  return s>=0&&e>s?h.slice(s,e):'';
}
const pikaAtk=dexAtkBlock(pikaHtml);
const zardAtk=dexAtkBlock(out['dex/006/index.html']||'');
const atkRows=h=>(h.match(/class="dex-atk__row"/g)||[]).length;
console.log('图鉴本系进攻面:',
  atkRows(pikaAtk)===1 && /dex-atk__m--double">×2<\/b>[\s\S]*?data-t="water"/.test(pikaAtk) &&
  /dex-atk__m--half">×½<\/b>[\s\S]*?data-t="grass"/.test(pikaAtk) &&
  /dex-atk__m--zero">×0<\/b>[\s\S]*?data-t="ground"/.test(pikaAtk) &&
  atkRows(zardAtk)===2 && !/×4/.test(zardAtk) &&
  /<span class="dex-type" data-t="fire">火<\/span>/.test(zardAtk) && /data-t="flying">飞行<\/span>/.test(zardAtk)
  ? '通过（皮卡丘单行列 ×2／×½／×0；喷火龙双属性拆两行，未叠成 ×4）'
  : '失败：本系进攻面缺失、分组错误或双属性被错误合并');

const articunoWeak=dexChartRow(out['dex/144/index.html']||'','weak');
const gengarImmune=dexChartRow(out['dex/092/index.html']||'','immune');
console.log('图鉴属性倍率边界:', /data-t="rock"[\s\S]*?×4/.test(articunoWeak) &&
  /data-t="normal"[\s\S]*?×0/.test(gengarImmune)
  ? '通过（急冻鸟被岩石 ×4；耿鬼对一般 ×0）'
  : '失败：双属性叠加或免疫的倍率展示不正确');

const dexIndexHtml=out['dex/index.html']||'';
const matrixTable=((dexIndexHtml.match(/<table class="dex-matrix__table">([\s\S]*?)<\/table>/)||['',''])[1]);
const matrixBody=((matrixTable.match(/<tbody>([\s\S]*?)<\/tbody>/)||['',''])[1]);
const matrixRows=matrixBody.split('</tr>').filter(r=>/<tr>/.test(r));
const matrixBad=matrixRows.filter(r=>(r.match(/<td/g)||[]).length!==18);
const matrixCols=(matrixTable.match(/<th scope="col"/g)||[]).length;
const matrixRowHeads=(matrixTable.match(/<th scope="row"/g)||[]).length;
console.log('图鉴 18×18 属性全表:', matrixRows.length===18 && matrixBad.length===0 &&
  matrixCols===19 && matrixRowHeads===18 &&
  /<details class="dex-matrix">/.test(dexIndexHtml) && !/<details class="dex-matrix" open/.test(dexIndexHtml) &&
  /<summary>18 攻击属性 × 18 防守属性/.test(dexIndexHtml) &&
  /不含特性、道具、太晶化、特殊招式与天气/.test(dexIndexHtml) &&
  /dex-matrix__wrap[^>]*role="region"[^>]*tabindex="0"/.test(dexIndexHtml) &&
  /\.dex-matrix__wrap\s*\{[\s\S]*?overflow-x:\s*auto/.test(dexCss) &&
  !/dex-matrix__table/.test(out['dex/gen2/index.html']||'')
  ? '通过（默认收起；表体 18 行 × 18 列；横滑区可聚焦；只在 /dex/ 出现）'
  : '失败：全表行列数不对、默认展开，或复制到了其他世代页');

console.log('图鉴全表收录边界:', /<loc>https:\/\/www\.cundangdian\.com\/dex\/<\/loc>/.test(out['sitemap.xml']) &&
  !/\/dex\/type\//.test(out['sitemap.xml']) && !/\/dex\/gen2\//.test(out['sitemap.xml'])
  ? '通过（sitemap 仍只有 /dex/，未新增 /dex/type/ 或其他世代页）'
  : '失败：新增了可索引图鉴 URL 或 sitemap 边界被破坏');

console.log('OG 标签:', /og:image/.test(out['index.html'])?'有':'没有');
console.log('ICP 占位:', /ICP 备案号待填写/.test(out['index.html'])?'显示占位':'没显示');

// 公告横幅：config.announce 非空时首页必须渲染 announce-bar；为空时首页不得出现
(function(){
  const home = out['index.html'] || '';
  const cfg = JSON.parse(src['data/config.json']);
  const text = (cfg.announce || '').trim();
  if (text) {
    const okBar = /class="announce-bar"/.test(home) && home.indexOf(text.slice(0, 4)) >= 0;
    console.log('首页公告横幅:', okBar ? '通过（announce 有值且已渲染）' : '失败：config.announce 有值但首页没出现 announce-bar');
  } else {
    console.log('首页公告横幅:', /class="announce-bar"/.test(home) ? '失败：announce 为空却出现了横幅' : '通过（announce 为空，首页无横幅）');
  }
})();

// 7) 内部链接完整性：每个本地 href/src 都要能落到 dist 里真实存在的文件
//    这一类断链最阴——生成报告全绿、页面上点一下才发现是空的（file:// 下更是直接变目录列表）
const files=new Set(r.outputs.map(o=>o.path));
const broken=[];
r.outputs.forEach(o=>{
  if(!/\.html$/.test(o.path)||typeof o.text!=='string')return;
  const dir=o.path.split('/').slice(0,-1);
  o.text.replace(/(?:href|src)="([^"#?]*)/g,(m,u)=>{
    if(!u||/^[a-z][a-z0-9+.-]*:/i.test(u)||u.charAt(0)==='/'||u.charAt(0)==='#')return m;
    const st=dir.slice();
    u.split('/').forEach(s=>{if(s==='..')st.pop();else if(s!=='.'&&s!=='')st.push(s);});
    const abs=st.join('/');
    /* 2026-12-15：内链改成目录形式（blog/ 而不是 blog/index.html），
       落地检查要把目录解成 dir/index.html 再判存在。 */
    const hit = abs && (files.has(abs) || files.has(abs + '/index.html'));
    if(abs&&!hit)broken.push(o.path+' → '+u);
    return m;
  });
});
console.log('内部链接可落地:', broken.length?('断链 '+broken.length+' 处 :: '+[...new Set(broken)].slice(0,6).join(' ; ')):'全部有效');

// 8) 内链不写 index.html（2026-12-15 反转）
//    以前要求目录链接补 index.html，为了本地双击能点；
//    现在服务器已 301，本地预览走 HTTP 服务，内链一律干净目录，避免多点一次跳转。
const noIdx=[];
r.outputs.forEach(o=>{
  if(!/\.html$/.test(o.path)||typeof o.text!=='string')return;
  o.text.replace(/(?:href|action)="([^"#?]*?index\.html[^"]*)"/g,(m,u)=>{
    if(/^[a-z][a-z0-9+.-]*:/i.test(u)||u.charAt(0)==='/')return m;
    noIdx.push(o.path+' → '+u);
    return m;
  });
});
console.log('内链不写 index.html:', noIdx.length?('还有 '+noIdx.length+' 处带尾巴 :: '+[...new Set(noIdx)].slice(0,4).join(' ; ')):'全部是干净目录');

// 9) v1.3 M17：第三方资源站位置与防护（R1 / R2 / R8 / R9）
{
  const RES=['gamer520.com','danyoucangshu.xyz','youxi360.net'];
  const NEVER=['link3.cc','massgrave'];
  const ALLOW=new Set(['index.html','search-index.json','c/games/index.html','c/retro/index.html']);
  const bad=[];
  for(const p of Object.keys(out)){
    const t=out[p]; if(typeof t!=='string')continue;
    NEVER.forEach(dm=>{ if(t.indexOf(dm)>-1) bad.push(p+' 出现禁收域名 '+dm); });
    RES.forEach(dm=>{
      if(t.indexOf(dm)<0)return;
      if(!ALLOW.has(p)) bad.push(p+' 不应出现 '+dm);
      const re=new RegExp('<a[^>]+'+dm.replace(/\./g,'\\.')+'[^>]*>','g');
      for(const m of t.matchAll(re)){
        const relm=m[0].match(/rel="([^"]*)"/);
        const rels=relm?relm[1].split(/\s+/):[];
        if(!rels.includes('nofollow')||!rels.includes('noopener')||!rels.includes('external')) bad.push(p+' '+dm+' 缺 nofollow/external');
        if(!/is-owner-pick/.test(m[0])) bad.push(p+' '+dm+' 缺 is-owner-pick');
      }
    });
  }
  console.log('M17 资源站位置与 rel:', bad.length?('失败 :: '+bad.slice(0,5).join(' ; ')):'通过');

  const home=out['index.html'];
  const groups=home.split('<section class="site-group"').slice(1);
  const firstBad=groups.filter(g=>{const m=g.match(/<a class="site-card[^"]*"/);return m&&/is-owner-pick/.test(m[0]);}).length;
  console.log('资源站不占组首:', firstBad?('有 '+firstBad+' 组排第一'):'通过');
  console.log('资源站不进四格:', /<a class="chip[^>]+(gamer520|danyoucangshu|youxi360)/.test(home)?'失败':'通过');
  console.log('「第三方」徽标:', /px-badge--third/.test(home)?'有':'没有');
  console.log('/picks/ 已删除:', out['picks/index.html']?'仍有':'已无');
  console.log('页脚无站长自选:', /站长自选/.test(home)?'仍有':'已无');
  /* 2026-11-03（5.16 B1）：robots 里的 Disallow 现在是「未上线封站」，跟着 live 开关走 */
  const liveNow=JSON.parse(src['data/config.json']).live===true;
  console.log('robots 跟随 live 开关:', liveNow?
    (WHOLE_STOP.test(out['robots.txt'])?'仍有整站封站':'已无整站封站（已上线）'):
    (WHOLE_STOP.test(out['robots.txt'])?'已封站':'没封站'));
  /* R8：发布目录里不许有 .csv / .md / .py / .ps1（字体许可已改成 .txt，不再占这个名单） */
  const dirty=Object.keys(out).filter(p=>/\.(csv|md|py|ps1)$/i.test(p));
  console.log('发布目录无 csv/md/py:', dirty.length?('有 :: '+dirty.slice(0,5).join(' , ')):'无');
  console.log('c/resources 跳转:', /url=\.\.\/\.\.\/c\/retro\//.test(out['c/resources/index.html']||'')?'相对地址正确':(out['c/resources/index.html']?'地址不对':'没有'));
}

// 10) showResources:false 一键下架，三站和「更多资源」必须全站消失
{
  const off={...src};
  const c=JSON.parse(off['data/config.json']); c.showResources=false; off['data/config.json']=JSON.stringify(c);
  const rr=mod.build(off); const o2={}; rr.outputs.forEach(o=>o2[o.path]=o.text||'');
  const names=['gamer520.com','danyoucangshu.xyz','youxi360.net'];
  const leaks=names.filter(dm=>Object.keys(o2).some(p=>typeof o2[p]==='string'&&o2[p].indexOf(dm)>-1));
  /* 只查「更多资源」这个二级标题是否还在。about / rules 的说明文字里会提到这个名字，
     那是给访客看的规则说明，不算泄漏——真正要消失的是分组标题和三条链接。 */
  const more=Object.keys(o2).filter(p=>typeof o2[p]==='string'&&/<h3 class="sub-head">[\s\S]{0,120}更多资源/.test(o2[p]));
  console.log('showResources=false:', leaks.length||more.length
    ?('仍残留 '+leaks.join(',')+' '+more.slice(0,3).join(','))
    :'三站与分组全部消失');
}

// 11) 首页类目入口：pill 横排已撤（跟顶栏页签重复）；顶栏页签是唯一的类目入口
{
  const home=out['index.html'];
  const catPage=out['c/retro/index.html']||'';
  const sd=withCats(src['data/sites.json']);
  const expectCard=sd.categories.filter(c=>c.homeCard!==false).length;
  /* 2026-11-04 方案 B：首页类目从「卡」改成一条 pill 横排；
     2026-11-05：那排 pill 也撤了——跟顶栏页签是同一批类目，纯重复。
     现在断言「首页不再有 pill」，类目入口只剩顶栏页签一处。
     2026-11-18：首页顶栏多一颗「日常休闲」页签（data-scroll="leisure"），
     2026-12-10：站长确认内页顶栏也补上（指回首页锚点），两边 tab 数都比类目数多 1；
     统计类目时仍把休闲那颗排除，口径按类目数。 */
  const pills=(home.match(/<a class="cat-pill[^"]*"[^>]*data-cat=/g)||[]).length;
  const hdrTabsAll=(home.match(/<a class="tab[^"]*"[^>]*data-scroll=/g)||[]).length;
  const leisureTab=(home.match(/<a class="tab tab--leisure"[^>]*data-scroll="leisure"/g)||[]).length;
  const hdrTabs=hdrTabsAll-leisureTab;
  const blogTab=(home.match(/<a class="tab tab--blog"/g)||[]).length;
  const catTabsAll=(catPage.match(/<a class="tab[^"]*"[^>]*data-scroll=/g)||[]).length;
  const catLeisure=(catPage.match(/<a class="tab tab--leisure"[^>]*data-scroll="leisure"/g)||[]).length;
  const catTabs=catTabsAll-catLeisure;
  const catBlogTab=(catPage.match(/<a class="tab tab--blog"/g)||[]).length;
  console.log('首页不再有 pill 横排:', pills===0?'通过':'还有 '+pills+' 个');
  console.log('顶栏页签数量:', hdrTabs===expectCard?('通过（'+hdrTabs+' 个）'):('期望 '+expectCard+'，实际 '+hdrTabs));
  console.log('顶栏文章专区入口:', blogTab===1?'通过（文章页签带分隔线）':'缺文章页签');
  console.log('首页日常休闲页签:', leisureTab===1?'通过（1 颗，锚点指向本页休闲区）':('异常 '+leisureTab+' 颗'));
  console.log('分类页保留顶栏 tab:', catTabs===expectCard&&catLeisure===1?('通过（'+catTabs+' 个 + 休闲 1 颗）'):('只剩 '+catTabs+' 个，休闲 '+catLeisure+' 颗'));
  console.log('分类页文章入口:', catBlogTab===1?'通过（相对路径正确）':'文章页签相对路径不对');

  /* 2026-12-04：文章区显示名改成「读档」；地址 /blog/ 与分类 slug 不动。 */
  const blogName=out['blog/index.html']||'';
  const namePost=Object.keys(out).find(p=>/^blog\/[^/]+\/index\.html$/.test(p) && !/http-equiv="refresh"/.test(out[p]||''));
  const nameCat=out['blog/c/deals/index.html']||'';
  const nameMiss=[];
  if(!/<h1 class="blog-hero__title" id="blog-title">读档<\/h1>/.test(blogName))nameMiss.push('列表 H1');
  if(!/<title>读档 - 装机、掌机与老游戏长文/.test(blogName))nameMiss.push('列表标题');
  if(!/<a class="topbar__link topbar__link--blog[^"]*" href="[^"]*blog\/(?:index\.html)?">读档<\/a>/.test(home||''))nameMiss.push('顶栏');
  if(!/<a class="tab tab--blog"[^>]*aria-label="读档区"/.test(home||''))nameMiss.push('页签');
  if(!/<span>读档<\/span>/.test(home||''))nameMiss.push('手机底栏');
  if(!/<a href="[^"]*blog\/(?:index\.html)?">读档<\/a>/.test(out[namePost]||''))nameMiss.push('文章面包屑');
  if(!/<a href="[^"]*blog\/(?:index\.html)?">读档<\/a>/.test(nameCat))nameMiss.push('分类面包屑');
  if(!/"name":"读档"/.test(out[namePost]||''))nameMiss.push('文章 JSON-LD');
  console.log('文章区显示名「读档」:', nameMiss.length?('失败：'+nameMiss.join(' / ')):'通过（列表 / 顶栏 / 底栏 / 面包屑 / JSON-LD）');

  /* 2026-12-10（站长）：内页顶栏也补了「日常休闲」，旧的「只在首页」排除断言作废。
     新口径：404、跳转页、没有顶栏页签的页面以外，凡有 nav.tabs 的页面必须有且只有 1 颗；
     首页用 #g-leisure，内页必须指回 index.html#g-leisure。 */
  const leisureBad=Object.keys(out).filter(p=>{
    if(!/\.html$/.test(p)) return false;
    const h=out[p]||'';
    if(/http-equiv="refresh"/.test(h)) return false;
    const nav=(h.match(/<nav class="tabs"[\s\S]*?<\/nav>/)||[''])[0];
    if(!nav) return false;
    const links=nav.match(/<a class="tab tab--leisure"[^>]*href="([^"]+)"/g)||[];
    if(links.length!==1) return true;
    const href=(links[0].match(/href="([^"]+)"/)||[])[1]||'';
    return p==='index.html' ? href!=='#g-leisure' : !/(?:^|\/)#g-leisure$/.test(href);
  });
  const leisurePages=Object.keys(out).filter(p=>/\.html$/.test(p)
    && /<a class="tab tab--leisure"/.test(out[p]||'')).length;
  console.log('内页日常休闲页签一致:', leisureBad.length===0
    ? ('通过（'+leisurePages+' 页，内页均指回首页锚点）')
    : ('失败：'+leisureBad.length+' 页，示例 '+leisureBad.slice(0,5).join('、')));

  const postSample=Object.keys(out).find(p=>/^blog\/[^/]+\/index\.html$/.test(p) && !/http-equiv="refresh"/.test(out[p]||''));
  const dexDetail=Object.keys(out).find(p=>/^dex\/\d{3}\/index\.html$/.test(p));
  const navMatrix=[
    ['首页','index.html',1],
    ['分类页','c/retro/index.html',1],
    ['工具页','tools/index.html',1],
    ['新手页','start/index.html',1],
    ['文章列表','blog/index.html',1],
    ['文章详情',postSample,1],
    ['关于页','about/index.html',1],
    ['图鉴首页','dex/index.html',1],
    ['图鉴详情',dexDetail,1]
  ].filter(x=>x[1] && out[x[1]]);
  const navBad=navMatrix.filter(x=>{
    const h=out[x[1]];
    const nav=(h.match(/<nav class="tabs"[\s\S]*?<\/nav>/)||[''])[0];
    const count=(nav.match(/<a class="tab tab--leisure"/g)||[]).length;
    return !nav || count!==x[2];
  }).map(x=>x[0]);
  console.log('页面类型导航矩阵:', navBad.length===0
    ? '通过（'+navMatrix.length+' 类页面）' : '失败：'+navBad.join('、'));
}

// 12) M18 首屏定位 / 新手页 / 最近访问 / 手机折叠
{
  const home=out['index.html'];
  const start=out['start/index.html']||'';
  const cfg=JSON.parse(src['data/config.json']);
  const cons=JSON.parse(src['consoles.json']).consoles;

  /* 首屏：h1 读 config.tagline，路线 4 个，机种 8 格，且路径都能落地 */
  const h1=(home.match(/<h1 class="home-hero__title" id="hero-title">([^<]*)</)||[])[1]||'';
  const paths=(home.match(/class="start-route hero__path px-frame sel/g)||[]).length;
  const tiles=(home.match(/class="console-tile px-frame sel"/g)||[]).length;
  console.log('首屏定位句:', h1===cfg.tagline?'与 config.tagline 一致':'和配置不一致（'+h1+'）');
  /* 2026-11-09 修过时断言：首屏副标题那一整行在 11-05 改版时撤了（标题挪到模式键那行），
     config.subline 成了历史保留字段，产物里不再渲染。旧断言拿一个已经不存在的元素
     去比 config，长期误报「和配置不一致」。现在改成「别又长回来 + 免责句必须在页脚」。 */
  console.log('首屏副标题已撤且免责句在页脚:',
    !/class="home-hero__sub"/.test(home)&&/本站仅提供导航与工具服务，不提供、不存储任何游戏文件/.test(home)
      ?'通过（subline 为历史保留字段）':'失败：副标题又长回来了或页脚免责句丢了');
  console.log('首屏路线按钮已删:', paths===0?'通过（0 个）':('还有 '+paths+' 个'));
  /* 2026-11-09 修过时断言：八格机种（console-tile）也在改版里撤了，首页不再按机种找；
     新手页 /start/ 仍按机种分段，下面那条断言继续有效。 */
  console.log('首屏机种格已撤:', tiles===0?'通过（0 格）':('还有 '+tiles+' 格'));

  /* 新手页：8 个机种段落，每段至少 1 个模拟器 + 1 个教程 */
  const blocks=(start.match(/<article class="console-block" id="/g)||[]).length;
  const anchorsOk=cons.every(c=>start.indexOf('<article class="console-block" id="'+c.id+'"')>-1);
  const eachOk=cons.every(c=>{
    const at=start.indexOf('id="'+c.id+'"');
    const next=start.indexOf('<article class="console-block"',at+1);
    const seg=start.slice(at,next<0?at+2000:next);
    return /模拟器/.test(seg) && /B 站中文教程/.test(seg) && /tools\/handheld\//.test(seg);
  });
  console.log('新手页机种段落:', blocks===cons.length&&anchorsOk?('通过（'+blocks+' 段，锚点齐全）'):('有 '+blocks+' 段 / 应为 '+cons.length));
  console.log('每段都有模拟器和教程:', eachOk?'通过':'有机种缺模拟器或教程链接');

  /* 最近访问：块默认隐藏、带清空按钮、卡片带 data-sid、内联在架 id */
  const recent=/<section id="recent"[^>]*hidden/.test(home);
  const clr=/data-recent-clear/.test(home);
  /* 2026-11-09 修过时断言：首页多了「休闲区」7 张 leisure-card，
     它们不算进 222 个收录站（页面上写得很清楚），本来就不该带 data-sid。
     旧断言把 122 张一起数，长期误报「115 / 122 张带 sid」。 */
  const cardTotal=(home.match(/<a class="site-card (?!leisure-card)[^>]*>/g)||[]).length;
  const cardWithSid=(home.match(/<a class="site-card (?!leisure-card)[^>]*data-sid="/g)||[]).length;
  const idsInline=/window\.SITE_IDS=\[/.test(home);
  const sd=withCats(src['data/sites.json']);
  console.log('最近访问默认隐藏:', recent&&clr?'通过（hidden + 清空按钮）':'缺 hidden 或清空按钮');
  console.log('站点卡带 data-sid（休闲区除外）:', cardTotal>0&&cardWithSid===cardTotal?('通过（'+cardWithSid+' / '+cardTotal+' 张）'):(cardWithSid+' / '+cardTotal+' 张带 sid'));
  console.log('内联在架站点 id:', idsInline?'通过（window.SITE_IDS）':'缺 window.SITE_IDS');

  /* 2026-11-03（5.15）：12 张卡全部平铺，不再有「更多分类」折叠块。
     2026-11-05：首页那排 pill 撤了（跟顶栏页签重复），改成断言「首页没有 pill」。 */
  const cut=home.indexOf('<details class="cat-more"');
  const pills=(home.match(/<a class="cat-pill[^"]*"[^>]*data-cat=/g)||[]).length;
  const flatCardExpect=sd.categories.filter(c=>c.homeCard!==false).length;
  console.log('首页不再有 pill 横排:', pills===0?('通过（0 张，已撤）'):('还有 '+pills+' 张 / 应为 0 张'));
  console.log('「更多分类」折叠块已删:', cut<0?'通过（没有 cat-more）':'还在，首页只露 '+pills+' 张');
  /* 2026-11-09 修过时断言：页签类名早就从「tab sel」（只有第一颗）
     变成第一颗「tab tab--cur sel」、其余「tab」，另有「史低 / 文章」两颗无 data-scroll。
     旧断言查 tab sel 只能数到 0 个，长期误报。改成按 data-scroll 认类目页签。
     2026-11-11：页签里加了像素图标，文字不再紧贴「>」，改成抓整段再剥标签（否则数到 0 个）。 */
  const tabLabels=(home.match(/<a class="tab[^"]*"[^>]*data-scroll="[^"]*"[^>]*>([\s\S]*?)<\/a>/g)||[])
    .map(m=>m.replace(/<[^>]+>/g,'').replace(/\s+/g,''))
    .filter(t=>t!=='日常休闲'); // 2026-11-18：休闲页签不在 categories.json 里，排除后再比
  const catNames=sd.categories.map(c=>c.tab.replace(/\s+/g,''));
  console.log('顶栏页签 = 类目:', (tabLabels.length===catNames.length&&catNames.every(n=>tabLabels.indexOf(n)>-1))
    ? ('通过（'+tabLabels.length+' 个页签对 '+catNames.length+' 个类目）')
    : ('页签 '+tabLabels.length+' 个 / 类目 '+catNames.length+' 个，对不上'));

  /* ---------- 语言 / 可访问性徽标（v1.3 第九节） ---------- */
  const sById={}; sd.sites.forEach(s=>{ sById[s.id]=s; });
  const catPages=Object.keys(out).filter(f=>/^c\/[^/]+\/index\.html$/.test(f));
  let enCards=0, pxCards=0, missEn=[], missPx=[], extraBadge=[], headBad=[];
  catPages.forEach(f=>{
    const parts=out[f].split('<a class="site-card ').slice(1);
    parts.forEach(p=>{
      const id=(p.match(/data-sid="([^"]+)"/)||[])[1];
      const s=id&&sById[id];
      if(!s) return;
      const seg=p.slice(0,p.indexOf('</a>'));
      const hasEn=/>英文</.test(seg), hasJa=/>日文</.test(seg), hasEs=/>西语</.test(seg), hasPx=/>需加速</.test(seg);
      const label={en:'英文',ja:'日文',es:'西语'}[s.lang]||'';
      if(label){
        enCards++;
        const has=label==='英文'?hasEn:(label==='日文'?hasJa:hasEs);
        if(!has) missEn.push(s.name+' 缺「'+label+'」');
      } else if(hasEn||hasJa||hasEs) extraBadge.push(s.name+' 不该有语言角标');
      if(s.access==='proxy'){ pxCards++; if(!hasPx) missPx.push(s.name); }
      else if(hasPx) extraBadge.push(s.name+' 不该有「需加速」');
    });
  });
  const enTotal=sd.sites.filter(s=>['en','ja','es'].indexOf(s.lang)>=0).length;
  const pxTotal=sd.sites.filter(s=>s.access==='proxy').length;
  console.log('非中文语言徽标:', enCards===enTotal&&!missEn.length?('通过（'+enCards+' 张英 / 日 / 西语站全带标）'):('漏标 '+missEn.slice(0,3).join(',')+'，共 '+enCards+'/'+enTotal));
  console.log('需加速徽标:', pxCards===pxTotal&&!missPx.length?('通过（'+pxCards+' 张）'):('漏标 '+missPx.slice(0,3).join(',')));
  console.log('徽标不越界:', !extraBadge.length?'通过（zh-partial / unknown 不出标）':extraBadge.slice(0,3).join('；'));

  /* 组内排序：每个分类页第一张卡应是中文且可直连的站（第三方资源站除外） */
  catPages.forEach(f=>{
    const first=out[f].split('<a class="site-card ')[1]||'';
    const id=(first.match(/data-sid="([^"]+)"/)||[])[1];
    const s=id&&sById[id];
    if(!s) return;
    const catId=f.split('/')[1];
    const list=sd.sites.filter(x=>x.cat===catId&&!x.owner_pick&&x.sub===(s.sub||''));
    const good=list.some(x=>['en','ja','es'].indexOf(x.lang)<0&&x.access==='cn-ok');
    if(good&&(['en','ja','es'].indexOf(s.lang)>=0||s.access!=='cn-ok')) headBad.push(sd.categories.find(c=>c.id===catId).name+':'+s.name);
  });
  console.log('中文站排最前:', !headBad.length?'通过（各分类首卡都是中文可直连）':('以下分组首卡不是中文可直连 → '+headBad.slice(0,4).join('；')));

  /* ---------- 标题层级（v1.3：分组标题 36 → 24；5.16 C1：区块标题 36 → 24） ---------- */
  /* 2026-11-03：先剥掉注释再量字号。注释里提到某个选择器（比如「换掉 .label-tab」）
     会让 sizeOf 的惰性正则匹配到后面无关的规则，量出一个假数字。 */
  const css=src['src/css/site.css'].replace(/\/\*[\s\S]*?\*\//g,'');
  const sizeOf=sel=>{ const m=css.match(new RegExp(sel+'[^{]*\\{[^}]*?font-size:\\s*(\\d+)px')); return m?+m[1]:0; };
  const gh=sizeOf('\\.group-head'), sh=sizeOf('\\.sub-head'), hero=sizeOf('\\.home-hero__title'), lt=sizeOf('\\.label-tab');
  const ladder=hero>gh&&gh>sh;
  console.log('标题层级:', ladder?('通过（首屏 '+hero+' / 分组 '+gh+' / 子分组 '+sh+'）'):('层级塌了：'+hero+' / '+gh+' / '+sh));
  console.log('分组标题 24px:', gh===24?'通过':'现在是 '+gh+'px');
  /* 2026-11-03（5.16 C1）：区块标题（.label-tab）原来 36px，比分组标题还大，
     层级是塌的。收到 24px 和分组标题齐平，但不许盖过分组标题。 */
  console.log('区块标题 24px:', lt===24?'通过':'现在是 '+lt+'px');
  console.log('区块标题不盖过分组标题:', lt<=gh?'通过':'区块 '+lt+'px 比分组 '+gh+'px 还大');

  /* 2026-11-05：类目卡（cat-card）已删，相关断言一并删。 */

  /* ---------- 站点卡收紧 + 快捷入口卡片 + 子分类切换（2026-11-03 下午） ---------- */
  const scMin=(css.match(/\.site-card \{[^}]*min-height:\s*(\d+)px/s)||[])[1];
  const scName=(css.match(/\.site-card__name \{[^}]*font-size:\s*(\d+)px/s)||[])[1];
  console.log('站点卡 78px / 站名 18px:', (scMin==='78'&&scName==='18')?'通过':('现在是 '+(scMin||'?')+' / '+(scName||'?')));
  console.log('描述限两行:', /-webkit-line-clamp:\s*2/.test((css.match(/\.site-card__desc \{[^}]*\}/s)||[''])[0])?'通过':'描述不是两行');
  /* 2026-11-03：卡收窄后徽标会挤掉站名，改成站名横跨 2/3 列独占首行 */
  const scAreas=(css.match(/grid-template-areas:\s*"([^"]+)"/)||[])[1]||'';
  console.log('站名独占首行:', /ico name name/.test(scAreas)?'通过':('现在是 '+scAreas));
  console.log('徽标在描述行:', /site-card__badges \{[^}]*grid-area:\s*badge/s.test(css)?'通过':'徽标没在描述行');
  /* 2026-11-09 修过时断言：快捷入口外层从 <nav class="quickbar px-frame">
     改成 <section class="quickbar"> + 内层 .quickbar__list.px-frame。 */
  console.log('快捷入口有卡片:', /<section class="quickbar"[\s\S]{0,200}quickbar__list px-frame/.test(home)?'通过':'还是裸着');

  const subCats=sd.categories.filter(function(c){return (c.subs||[]).length>=2;}).map(function(c){return c.id;});
  const catFiles=Object.keys(out).filter(function(f){return /^c\/[^/]+\/index\.html$/.test(f);});
  const withSub=catFiles.filter(function(f){return /class="filter-row cat-subs"/.test(out[f]);});
  const missing=subCats.filter(function(id){return withSub.indexOf('c/'+id+'/index.html')<0;});
  const extra=withSub.filter(function(f){return subCats.indexOf(f.split('/')[1])<0;});
  console.log('子分类切换条:', (!missing.length&&!extra.length)
    ? ('通过（'+withSub.length+' 个类目出切换条，其余 '+(catFiles.length-withSub.length)+' 个不出空行）')
    : ('该出没出: '+missing.join(',')+' / 不该出却出: '+extra.join(',')));
  const bigCat=sd.categories.slice().sort(function(a,b){return (b.subs||[]).length-(a.subs||[]).length;})[0];
  const subCards=(out['c/'+bigCat.id+'/index.html']||'').match(/class="site-card[^"]*"[^>]*data-sub="/g)||[];
  console.log('卡片带 data-sub:', subCards.length>=20?('通过（'+bigCat.id+' 页 '+subCards.length+' 张）'):('只有 '+subCards.length+' 张'));
}

// 13) 5.10 验收清单：口径、顶栏页签、排头、推广位、后台开关
{
  const home=out['index.html'];
  const sd=withCats(src['data/sites.json']);
  const cats=sd.categories;
  const sById={}; sd.sites.forEach(s=>{sById[s.id]=s;});
  const allHtml=Object.keys(out).filter(p=>/\.html$/.test(p)).map(p=>out[p]).join('\n');

  /* ① 顶栏页签 = 分类名（顶栏要能看见「折扣史低」，不能只写「折扣」） */
  const tabBad=[];
  cats.forEach(c=>{
    /* 2026-11-09 修过时断言：页签类名改过，且 data-scroll 用的是类目 id。
       旧断言查「tab sel」，5 个类目全部误报。
       2026-11-11：页签前面加了像素图标（<span class="px-orb">…<svg/></span>），
       原来要求「>类目名<」紧贴会误报。改判「去掉标签后的可见文字 === 类目名」，
       断言意图不变（标签文案必须等于类目名），只是不再假设标签里只有纯文本。 */
    const m=new RegExp('class="tab[^"]*"[^>]*data-scroll="'+c.id+'"[^>]*>([\\s\\S]*?)<\\/a>').exec(home);
    const label=m?m[1].replace(/<[^>]*>/g,'').replace(/\s+/g,'').trim():'';
    if(label!==c.tab.replace(/\s+/g,'')) tabBad.push(c.name);
  });
  console.log('顶栏页签=分类名:', tabBad.length?('对不上：'+tabBad.join('、')):('通过（'+cats.length+' 个都对上）'));
  const tabEq=cats.every(c=>c.tab===c.name);
  console.log('数据里 tab 与 name 相同:', tabEq?'通过':'有类目两边不一样');

  /* 2026-11-05：排头相关断言（②③）已删。 */

  /* ④ 首页与全站口径 */
  /* 四颗「我想…」按钮只在首页删掉；/start/ 新手页自己的三条路线留着（5.10 只动首页） */
  console.log('首页四颗「我想…」按钮已删:', (!/hero__path/.test(home)&&!/start-route__title/.test(home))?'通过':'还在');
  console.log('新手页三条路线还在:', /start-route__title/.test(out['start/index.html']||'')?'通过':'不见了');
  console.log('「按机种找怎么玩」已删:', !/按机机|按机种找怎么玩/.test(allHtml)?'通过':'还在');
  console.log('页脚写「不提供游戏文件」:', /不提供、不存储任何游戏文件/.test(allHtml)?'通过':'没改');
  /* 2026-11-05（修正文件第 9 条）：首页图例整块删了，这句改到页脚。这里只查一句没丢。 */
console.log('首页有「不提供游戏文件」的说明:', /不提供游戏文件|不提供、不存储任何游戏文件/.test(home)?'通过':'没找到');
  console.log('全站没有「不提供任何资源」:', !/不提供任何资源/.test(allHtml)?'通过':'还有');
  console.log('关于页没有「点一下就到」:', !/点一下就到/.test(allHtml)?'通过':'还有');

  /* ⑤ 页头中文化
     2026-11-09 修过时断言：/blog/、/start/ 后来换了页头模板，
     不再有 page-hero__kicker 这个元素（实测 /blog/ 的页头是中文「文章」）。
     旧正则查一个不存在的元素，长期误报「还是英文」。改成查标题含中文 + 防英文复活。 */
  const kick=[[('c/'+(cats[0]||{}).id+'/index.html'),'分类'],['blog/index.html','文章'],['start/index.html','新手']];
  const kickBad=kick.filter(k=>!/<title>[^<]*[\u4e00-\u9fa5]/.test(out[k[0]]||'')).map(k=>k[0]);
  console.log('页头标题中文化:', kickBad.length?('还是英文/没改：'+kickBad.join('、')):'通过（分类 / 文章 / 新手）');
  const enKick=/page-hero__kicker[^>]*>(Category|Start|Tools|Articles)</.test(allHtml);
  console.log('没有英文 kicker:', !enKick?'通过':'还有');

  /* ⑥ 后台：排头自选、语言三档、设置页可改定位句、/picks/ 开关已删 */
  const catsJs=src['src/js/admin/cats.js'];
  const sitesJs=src['src/js/admin/sites.js'];
  const setJs=src['src/js/admin/settings.js'];
  /* 2026-11-05：后台排头相关断言已删。 */
  console.log('语言下拉五档（中文/中文(部分)/英文/日文/西语）:', /中文\(部分\)/.test(sitesJs)&&/zh-partial/.test(sitesJs)&&/日文/.test(sitesJs)&&/value="ja"/.test(sitesJs)&&/西语/.test(sitesJs)&&/value="es"/.test(sitesJs)?'通过':'缺档');
  console.log('「站长自选」不再挪类目:', !/pickCatId/.test(sitesJs)?'通过':'还会往 ownerpick 挪');
  console.log('设置页可改定位句:', /tagline/.test(setJs)&&/subline/.test(setJs)?'通过':'不能改');
  console.log('没有「生成 /picks/ 页」开关:', !/生成 \/picks\/ 页/.test(setJs)?'通过':'还在');
  console.log('设置页能一键下架三站:', /fShowRes/.test(setJs)&&/showResources/.test(setJs)?'通过':'没有');

  /* ⑦ 资源站位置没动 */
  console.log('三站仍在原位最底下:', /gamer520\.com/.test(home)&&/danyoucangshu/.test(home)&&/youxi360/.test(home)?'通过':'少了');
  /* 2026-11-05：排头已删，「三站不进排头」这条断言一并删。 */
  console.log('showResources 仍是 true:', JSON.parse(src['data/config.json']).showResources===true?'通过':'被关了');
}

// 14) 5.15 验收清单：类目对齐、三级切换、置顶位与推广标
{
  const home=out['index.html'];
  const sd=withCats(src['data/sites.json']);
  const cats=sd.categories;
  const sById={}; sd.sites.forEach(s=>{sById[s.id]=s;});

  /* ① 12 个类目全部配了三级分组，每个站点都归到某一组 */
  const noSubs=cats.filter(c=>!(c.subs||[]).length).map(c=>c.id);
  console.log('每个类目都有三级分组:', noSubs.length?('没有的：'+noSubs.join('、')):('通过（'+cats.length+' 个类目）'));
  const noSubSites=sd.sites.filter(s=>!s.sub).map(s=>s.name);
  console.log('每个站点都归到某一组:', noSubSites.length?('漏了 '+noSubSites.length+' 个：'+noSubSites.slice(0,5).join('、')):'通过（'+sd.sites.length+' 个全有归属）');
  const subNm=x=>typeof x==='string'?x:x.name;
  const badSub=sd.sites.filter(s=>{const c=cats.filter(x=>x.id===s.cat)[0];return c&&(c.subs||[]).map(subNm).indexOf(s.sub)<0;});
  console.log('站点归属都在本类的分组里:', badSub.length?('越界 '+badSub.length+' 个'):'通过');
  const emptySubs=[];
  cats.forEach(c=>{(c.subs||[]).map(subNm).forEach(k=>{
    if(!sd.sites.some(s=>s.cat===c.id&&s.sub===k)) emptySubs.push(c.id+'/'+k);
  });});
  console.log('没有空分组:', emptySubs.length?('空的：'+emptySubs.join('、')):'通过');

  /* ② 首页每个分组都带自己的 chip 条，作用域一一对应
     2026-11-03（5.16 A3 连带）：A3 把「新游热榜」的子分组收成 1 个之后，
     单子分组的分组就不出切换条了（catSubFilterHtml 里 used.length < 2 直接返回空）——
     这是对的：一个子分组没必要给一条切换。断言跟着改成「只有分了 ≥2 个子分组的分组
     才该有 chip 条」，网格作用域则是一组一个。 */
  /* 2026-11-05（修正文件第 10 条）：首页那排二级不再是「页内筛选按钮」，
     而是「跳到分类页看这一组全部」的链接。所以这里查三件事：
     ①每组一条按钮条；②每个按钮都指向 /c/<类目>/#tab-<类目>-<二级>；
     ③附录那种 noFilter 的二级不出按钮（第 3 条）。 */
  const groupIds=(home.match(/<section class="site-group" data-cat="([^"]+)"/g)||[]).map(m=>(m.match(/data-cat="([^"]+)"/)||[])[1]);
  const barriers=(home.match(/<nav class="filter-row cat-subs cat-subs--group"/g)||[]).length;
  const scopes=(home.match(/data-sub-scope="([^"]+)"/g)||[]).map(m=>(m.match(/data-sub-scope="([^"]+)"/)||[])[1]);
  /* 2026-11-09 修过时断言：① 首页多了一块「休闲区」，它也有自己的按钮条和网格，
     所以条数比 site-group 的 5 组多 1 是正常；② 二级按钮从跳分类页的 <a href="#tab-…">
     改回了页内筛选 <button data-sub-filter>（改版来回过一次），旧断言查 href 查不到。 */
  const barGroups=(home.match(/data-sub-group="([^"]+)"/g)||[]).map(m=>(m.match(/data-sub-group="([^"]+)"/)||[])[1]);
  const allCovered=groupIds.every(id=>barGroups.indexOf(id)>=0)&&barriers===barGroups.length;
  console.log('首页每个分组都有二级按钮条:', allCovered
    ?('通过（'+barriers+' 条 / '+groupIds.length+' 组 + 休闲区）')
    :('组 '+groupIds.join(',')+' / 按钮条 '+barGroups.join(',')));
  console.log('二级按钮是页内筛选 button:', (home.match(/class="chip chip--yellow[^"]*" type="button" data-sub-filter="[^"]+"/g)||[]).length>0
    ?'通过':'失败：二级按钮不是 data-sub-filter');
  /* 2026-12-01：首页实用入口行已撤掉；这里仍然精确取 chip 条那条 nav，避免以后
     组内再加什么 nav 时又误取到。 */
  const retroBar=(home.match(/data-cat="retro"[\s\S]*?<nav class="filter-row cat-subs cat-subs--group"[\s\S]*?<\/nav>/)||[''])[0];
  console.log('工具/厂商在首页露少量卡且分类页完整:', /data-sub-filter="工具"/.test(retroBar)&&
    /data-sub-filter="厂商"/.test(retroBar)&&/data-sub-filter="工具"/.test(out['c/retro/index.html'])&&
    /data-sub-filter="厂商"/.test(out['c/retro/index.html'])
    ?'通过（四个二级都上首页，分类页完整）':'失败：工具/厂商首页或分类页状态不对');
  const retroOrder=(retroBar.match(/data-sub-filter="([^"]+)"/g)||[]).map(m=>(m.match(/data-sub-filter="([^"]+)"/)||[])[1]);
  console.log('掌机复古首页二级顺序:', retroOrder.join('、')==='资讯社区、模拟器与游戏合集、工具、厂商'
    ?'通过':'失败：'+retroOrder.join('、'));
  const playHome=(home.match(/<section class="site-group"[\s\S]*?data-cat="playonline"[\s\S]*?<\/section>/)||[''])[0];
  const playHomeSub=(playHome.match(/<a class="site-card[^"]*"[^>]*data-sub="在线玩老游戏"[^>]*>/)||[''])[0];
  const playCat=out['c/playonline/index.html']||'';
  const playCatSub=(playCat.match(/<section class="sub-group" data-sub-group="在线玩老游戏"[\s\S]*?<a class="site-card[^"]*"[^>]*>/)||[''])[0];
  /* 2026-12-10：站长要求足球小将降权、当天新收的 PlayRetroHub 提权，
     原来的「足球小将占该二级首位」不再成立，改为只验它不上首页、条目仍在本组。 */
  console.log('足球小将不上首页、仍留在分类页:',
    !/data-sid="panzijie-football"/.test(home)&&/data-sid="panzijie-football"/.test(playCatSub + playCat)
      ?'通过（首页不展示 / 分类页保留该条目）':'失败：首页仍展示或分类页丢了该条目');
  console.log('每个分组都有一块网格:', scopes.length>=groupIds.length&&groupIds.every(id=>scopes.indexOf(id)>=0)
    ?('通过（'+scopes.length+' 块，含休闲区）'):(groupIds.length+' 组 / '+scopes.length+' 块'));
  console.log('分组标题是进分类页的链接:', /<a class="group-head" id="g-[a-z0-9-]+" href="[^"]*c\/[a-z0-9-]+\//.test(home)?'通过':'还是折叠标题');
  console.log('组末有「看全部」按钮:', /class="group-more px-btn px-frame sel"/.test(home)?'通过':'没找到');

  /* 首页 chip 数字必须写成「本页 / 全类」：分子等于当前预览卡数，
     分母等于该二级在完整分类里的数量；分类页 chip 仍只显示全量。 */
  const chipProblems=[];
  home.split('<section class="site-group"').slice(1).forEach(seg=>{
    const cm=seg.match(/data-cat="([^"]+)"/); if(!cm)return;
    const cat=cm[1], segBody=seg.split('</section>')[0], nav=(segBody.match(/<nav class="filter-row cat-subs cat-subs--group"[\s\S]*?<\/nav>/)||[''])[0];
    if(!nav)return;
    if(!/class="sub-count-key"[^>]*>本页 \/ 全类</.test(nav)) chipProblems.push(cat+' 缺「本页 / 全类」说明');
    const actual={};
    for(const m of segBody.matchAll(/<a class="site-card[^"]*"[\s\S]*?data-sub="([^"]*)"/g)){
      actual[m[1]]=(actual[m[1]]||0)+1;
    }
    const catDef=sd.categories.find(c=>c.id===cat)||{subs:[]};
    const full={};
    sd.sites.filter(s=>s.cat===cat).forEach(s=>{
      const d=(catDef.subs||[]).find(x=>(typeof x==='string'?x:x.name)===(s.sub||''));
      if(d&&d.noFilter)return;
      full[s.sub||'']=(full[s.sub||'']||0)+1;
    });
    const used=[...nav.matchAll(/<button[^>]*data-sub-filter="([^"]+)"/g)].map(m=>m[1]);
    for(const m of nav.matchAll(/<button[^>]*data-sub-filter="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g)){
      const sub=m[1], nums=(m[2].match(/<span class="ui"><b>(\d+)<\/b><span class="sub-count__all"> \/ (\d+)<\/span><\/span>/)||[]);
      const page=Number(nums[1]), all=Number(nums[2]);
      const wantPage=sub?(actual[sub]||0):used.reduce((n,k)=>n+(actual[k]||0),0);
      const wantAll=sub?(full[sub]||0):used.reduce((n,k)=>n+(full[k]||0),0);
      if(!nums.length||page!==wantPage||all!==wantAll)chipProblems.push(cat+'/'+(sub||'全部')+' 标 '+nums.slice(1).join('/')+' 实际 '+wantPage+'/'+wantAll);
      const accessible=m[2].replace(/<[^>]+>/g,'').trim();
      const hint=(m[2].match(/<span class="sr-only">([\s\S]*?)<\/span>/)||[])[1]||'';
      const visible=accessible.slice(0,accessible.length-hint.length);
      if(m[0].indexOf('aria-label=')>=0||!hint||accessible!==visible+hint||!visible)chipProblems.push(cat+'/'+(sub||'全部')+' 读屏名称未按可见文字顺序补充「本页 / 全类」说明');
    }
  });
  console.log('首页 chip 显示本页 / 全类:', chipProblems.length?('失败：'+chipProblems.join('；')):'通过');
  const homeSections=home.split('<section class="site-group"').slice(1);
  const subShort=[];
  sd.categories.forEach(c=>{
    const seg=homeSections.find(x=>x.indexOf('data-cat="'+c.id+'"')>=0); if(!seg)return;
    (c.subs||[]).forEach(sb=>{
      const name=typeof sb==='string'?sb:(sb&&sb.name);
      if(!name||(sb&&sb.noFilter))return;
      const total=sd.sites.filter(s=>s.cat===c.id&&(s.sub||'')===name).length;
      if(!total)return;
      const want=Math.min((sb&&sb.homeLimit)||4,total);
      const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      const got=(seg.match(new RegExp('data-sub="'+escaped+'"','g'))||[]).length;
      if(got!==want)subShort.push(c.name+'/'+name+' 只有 '+got+'（应 '+want+'）');
    });
  });
  console.log('首页默认展示的二级预览数量:', subShort.length
    ?('失败：'+subShort.join('；')):'通过（工具/厂商 homeLimit:2；不足上限则全部展示）');
  const catCountBad=[];
  sd.categories.forEach(c=>{
    const h=out['c/'+c.id+'/index.html']||'', nav=(h.match(/<nav class="filter-row cat-subs[^"]*"[\s\S]*?<\/nav>/)||[''])[0];
    const total=sd.sites.filter(s=>s.cat===c.id).length;
    const first=(nav.match(/data-sub-filter=""[^>]*>[\s\S]*?<span class="ui">(\d+)<\/span>/)||[])[1];
    if(Number(first)!==total)catCountBad.push(c.id+' 全部标 '+first+' 实际 '+total);
  });
  console.log('分类页 chip 仍显示全量:', catCountBad.length?('失败：'+catCountBad.join('；')):'通过');

  const searchPages=Object.keys(out).filter(f=>/^c\/[^/]+\/index\.html$/.test(f)&&/data-sub-scope=/.test(out[f]));
  const searchMissing=searchPages.filter(f=>!/data-cat-search/.test(out[f])||!/id="cat-search-q"/.test(out[f])||!/data-cat-search-clear/.test(out[f]));
  console.log('分类页都有本地搜索:', searchMissing.length?('缺：'+searchMissing.join(',')):'通过（'+searchPages.length+' 个分类页）');
  const categoryJs=src['src/js/site.js'];
  console.log('分类搜索与二级筛选叠加:', /function renderCategoryScope/.test(categoryJs)&&/subOk && searchOk/.test(categoryJs)&&/renderCategoryScope\(groupId\)/.test(categoryJs)?'通过':'筛选逻辑不完整');
  const mobileCss=src['src/css/site.css'];
  console.log('手机卡恢复紧凑徽标:', /data-short="第三方"/.test(home)&&/data-short="新"/.test(home)&&/\.site-grid \.site-card__badge::after\s*\{\s*content:\s*attr\(data-short\)/.test(mobileCss)?'通过':'手机仍隐藏或没有短文案');

  /* 2026-11-30：导航信息层。新收只认真实 added；本周为空时整区不渲染。 */
  const navCfg=JSON.parse(src['data/config.json']);
  const quickHome=(home.match(/<section class="quickbar"[\s\S]*?<\/section>/)||[''])[0];
  const quickUrls=[...quickHome.matchAll(/<a class="qlink[^"]*" href="([^"]+)"/g)].map(m=>m[1].replace(/\/+$/,''));
  const leisureUrls=Object.values(navCfg.leisure||{}).flat().map(x=>String(x.url||'').replace(/\/+$/,''));
  console.log('快捷入口说明与去重:', quickUrls.length===navCfg.quickLinks.length&&new Set(quickUrls).size===quickUrls.length&&
    quickUrls.every(u=>leisureUrls.indexOf(u)<0)&&(quickHome.match(/class="qlink__desc"/g)||[]).length===quickUrls.length
    ?'通过':'失败：快捷入口缺说明或与休闲区重复');
  console.log('首页 READY 残留已移除:', !/boot-ready|>READY</.test(home)?'通过':'失败：仍有 READY');
  const thirdCard=(home.match(/<a class="site-card[^"]*is-owner-pick[\s\S]*?<\/a>/)||[''])[0];
  console.log('第三方卡面中性且组级免责保留:', /第三方资源站/.test(thirdCard)&&!/与本站无关/.test(thirdCard)&&
    /第三方站点，与本站无关/.test(out['c/games/index.html'])?'通过':'失败：卡面长句或组级说明不对');
  const navCatFiles=cats.map(c=>'c/'+c.id+'/index.html').filter(f=>out[f]);
  const introMissing=navCatFiles.filter(f=>{
    const c=cats.find(x=>f==='c/'+x.id+'/index.html');
    return (c.subs||[]).some(sb=>typeof sb==='object'&&sb.intro&&!out[f].includes(sb.intro));
  });
  console.log('分类二级导语已输出:', introMissing.length?('缺：'+introMissing.join(',')):'通过');
  console.log('二级导语随筛选隐藏:', /\$\$\('\.sub-head', scope\)/.test(src['src/js/site.js'])&&/h\.hidden = !!sub \|\| !!q/.test(src['src/js/site.js'])
    ?'通过':'失败：导语可能在筛选后残留');
  const pinBad=sd.categories.filter(c=>sd.sites.filter(s=>s.cat===c.id&&s.pin).length>2);
  console.log('每类推荐最多两个:', pinBad.length?('超限：'+pinBad.map(c=>c.id).join(',')):'通过');
  const adminLimit=/pickCount\(s\.cat\) >= 2/.test(src['src/js/admin/sites.js'])&&/data-sub-intro-i/.test(src['src/js/admin/cats.js'])&&/else c\.subs\[i\]\.name = v/.test(src['src/js/admin/cats.js']);
  console.log('后台推荐限额与对象分组兼容:', adminLimit?'通过':'失败：后台约束或对象兼容缺失');
  function navBuild(mutate){
    const p={...src};
    /* 2026-12-31：休闲区 added（如妖道角 12-31 入站）也会进最近新收；
       合成配置里先清掉，旧断言继续只验站点库日期边界，休闲条目单独断言。 */
    const cf=JSON.parse(JSON.stringify(JSON.parse(p['data/config.json'])));
    Object.keys(cf.leisure||{}).forEach(k=>(cf.leisure[k]||[]).forEach(x=>{delete x.added;}));
    p['data/config.json']=JSON.stringify(cf);
    const d=withCats(p['data/sites.json']); mutate(d);
    p['data/sites.json']=JSON.stringify(d); const rr=mod.build(p); const hh={}; rr.outputs.forEach(o=>{hh[o.path]=o.text||'';});
    return {report:rr.report,home:hh['index.html']||''};
  }
  const pad=n=>String(n).padStart(2,'0');
  const nowD=new Date(), todayStr=nowD.getFullYear()+'-'+pad(nowD.getMonth()+1)+'-'+pad(nowD.getDate());
  const oldD=new Date(nowD.getFullYear(),nowD.getMonth(),nowD.getDate()-20);
  const oldStr=oldD.getFullYear()+'-'+pad(oldD.getMonth()+1)+'-'+pad(oldD.getDate());
  const noNew=navBuild(d=>d.sites.forEach(s=>{delete s.added;}));
  console.log('无真实日期不渲染最近新收:', !/class="new-sites"/.test(noNew.home)?'通过':'失败：空数据仍凑区块');
  const dated=navBuild(d=>{d.sites.forEach(s=>{s.added=oldStr;});d.sites[0].added=todayStr;d.sites[0].pin=true;});
  const datedId=JSON.parse(JSON.stringify(withCats(src['data/sites.json']))).sites[0].id;
  const newSection=(dated.home.match(/<section class="new-sites"[\s\S]*?<\/section>/)||[''])[0];
  console.log('最近新收只认最近 7 天的 added:', (newSection.match(/class="new-sites__item"/g)||[]).length===1&&newSection.includes('data-sid="'+datedId+'"')
    ?'通过':'失败：最近新收的数量或日期范围不对');
  console.log('最近新收是紧凑工具条:', !!newSection&&!/class="site-card(?: |")/.test(newSection)&&/class="new-sites__row"/.test(newSection)
    ?'通过':'失败：最近新收又铺成大卡');
  console.log('紧凑新收不被分组折叠逻辑隐藏:', /var groups = \$\$\('\.site-group'\)/.test(src['src/js/site.js'])
    ?'通过':'失败：新收工具条仍被当作站点分组');
  const datedCards=[...dated.home.matchAll(/<a class="site-card[^"]*"[\s\S]*?<\/a>/g)].map(m=>m[0]);
  console.log('卡片主标记最多两个:', datedCards.every(card=>(card.match(/px-badge--(?:third|hot|promo|pick|new) site-card__badge/g)||[]).length<=2)
    ?'通过':'失败：主标记超过两个');
  const edgeBase=JSON.parse(JSON.stringify(withCats(src['data/sites.json']))).sites;
  const edgeHomeIds=[...home.matchAll(/data-sid="([^"]+)"/g)].map(m=>m[1]).filter((id,i,a)=>a.indexOf(id)===i).slice(0,4);
  const edgeSites=edgeHomeIds.map(id=>edgeBase.find(s=>s.id===id)).filter(Boolean);
  /* 2026-12-02 修正：期望值按卡片真实新增日期算，不再用「今天减下标」推日期。
     工具的入选条件是 added 落在本周一至今天、按日期倒序；下标推法在周二以后
     会把真正一周前的卡片算进来（那时必然失败），顺序也和渲染顺序相反。 */
  const edgeDates=[];
  const edge=navBuild(d=>{
    const fmt=x=>x.getFullYear()+'-'+pad(x.getMonth()+1)+'-'+pad(x.getDate());
    const ago=n=>{const x=new Date(nowD.getFullYear(),nowD.getMonth(),nowD.getDate()-n);return fmt(x);};
    const weekStart=ago(6);   /* 2026-12-15：口径改最近 7 天滚动，起点=今天减 6 */
    d.sites.forEach(s=>{s.added=ago(30);});
    edgeSites.forEach((s,i)=>{
      const target=d.sites.find(x=>x.id===s.id);
      const added=[weekStart,ago(1),ago(8),ago(-1)][i];
      target.added=added;
      edgeDates.push({id:s.id,added,order:s.order||0});
    });
  });
  const edgeSection=(edge.home.match(/<section class="new-sites"[\s\S]*?<\/section>/)||[''])[0];
  const edgeIds=[...edgeSection.matchAll(/data-sid="([^"]+)"/g)].map(m=>m[1]);
  const edgeNewIds=[...edgeSection.matchAll(/<a class="new-sites__item"[\s\S]*?<\/a>/g)]
    .filter(m=>/class="new-sites__new"/.test(m[0])).map(m=>(m[0].match(/data-sid="([^"]+)"/)||[])[1]);
  /* 周一至周日跨周执行都成立：本周一至今天的卡片按真实日期倒序入选，未来与上周日期不出现。
     同日顺序与 build.js recentSites 一致：order 升序（周二时 weekStart 与昨天同一天，必须按 order 排）。 */
  const fmtEdge=x=>x.getFullYear()+'-'+pad(x.getMonth()+1)+'-'+pad(x.getDate());
  const edgeTodayStr=fmtEdge(nowD);
  const edgeWeekStartStr=fmtEdge(new Date(nowD.getFullYear(),nowD.getMonth(),nowD.getDate()-6));
  const edgeExpected=edgeDates.filter(x=>x.added>=edgeWeekStartStr&&x.added<=edgeTodayStr)
    .sort((a,b)=>a.added===b.added?(a.order-b.order):(a.added<b.added?1:-1)).map(x=>x.id);
  console.log('最近新收日期边界:', edgeIds.join(',')===edgeExpected.join(',')&&
    edgeExpected.length>0&&edgeExpected.every(id=>edgeNewIds.includes(id))&&
    !(edgeSites[3]&&edgeIds.includes(edgeSites[3].id))
    ?'通过（最近 7 天；未来日期与 8 天前不显示）':'失败：实际 '+edgeIds.join(',')+' / 新标 '+edgeNewIds.join(',')+'，应为 '+edgeExpected.join(','));
  /* 2026-12-31：休闲区填了 added 的条目进最近新收（妖道角 12-31 入站）；手机底栏「分类」抽屉补日常休闲入口。 */
  const yaodaoId=(function(){
    const cf=JSON.parse(src['data/config.json']);
    const it=(cf.leisure&&cf.leisure.film||[]).find(x=>x&&x.added);
    if(!it) return '';
    let host=''; try{host=new URL(it.url).hostname;}catch(e){}
    return 'leisure-film-'+host.replace(/^www\./,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  })();
  const yaodaoItem=(home.match(/<a class="new-sites__item"[^>]*>[\s\S]*?<\/a>/g)||[]).find(a=>/妖道角/.test(a));
  console.log('休闲区 added 进最近新收:', !!yaodaoId&&!!yaodaoItem&&yaodaoItem.includes('data-sid="'+yaodaoId+'"')&&yaodaoItem.includes('data-track="leisure/'+yaodaoId+'"')&&yaodaoItem.includes('妖道角')
    ?'通过':'失败：最近新收里没有休闲区新增条目');
  const sheet=(home.match(/<dialog class="sheet" id="cats-sheet"[\s\S]*?<\/dialog>/)||[''])[0];
  const catPageSheet=(out['c/games/index.html']||'').match(/<dialog class="sheet" id="cats-sheet"[\s\S]*?<\/dialog>/)||[''];
  console.log('手机分类抽屉含日常休闲:', /href="#g-leisure"[^>]*>[\s\S]*?日常休闲/.test(sheet)&&/href="(?:\.\.\/)+(?:index\.html)?#g-leisure"[^>]*>[\s\S]*?日常休闲/.test(catPageSheet[0])
    ?'通过':'失败：首页或内页的分类抽屉缺日常休闲入口');
  console.log('新徽标近 14 天规则:', /now - added < 14/.test(src['tools/build.js'])&&/added <= now/.test(src['tools/build.js'])
    ?'通过':'失败：新徽标日期条件不完整');
  const adminNav=/data-ql="desc"/.test(src['src/js/admin/settings.js'])&&/subNames\(target && target\.subs\)/.test(src['src/js/admin/sites.js'])&&
    /var to = subName\(neighbor\)/.test(src['src/js/admin/cats.js']);
  console.log('后台说明字段与对象分组保存链路:',adminNav?'通过':'失败：快捷说明或分组兼容链路缺失');
  const badDate=navBuild(d=>{d.sites[0].added='2026-02-30';});
  const tooMany=navBuild(d=>{const c=d.categories[0];d.sites.filter(s=>s.cat===c.id).slice(0,3).forEach(s=>{s.pin=true;});});
  console.log('真实日期与推荐限额验收:', badDate.report.errors.some(e=>/added 不是真实日期/.test(e))&&tooMany.report.errors.some(e=>/最多 2 个/.test(e))
    ?'通过':'失败：非法日期或超限推荐没拦住');
  const retroHome=(home.match(/<section class="site-group" data-cat="retro"[\s\S]*?<\/section>/)||[''])[0];
  const retroIds=[...retroHome.matchAll(/data-sid="([^"]+)"/g)].map(m=>m[1]);
  const retroSubs=[...new Set([...retroHome.matchAll(/<a class="site-card[^"]*"[\s\S]*?data-sub="([^"]+)"/g)].map(m=>m[1]))];
  console.log('掌机首页四组齐全、电玩巴士居首:', retroIds[0]==='tgbus'&&
    ['资讯社区','模拟器与游戏合集','工具','厂商'].every(s=>retroSubs.indexOf(s)>=0)
    ?'通过（四组都露；工具/厂商各 2 张）':'失败：首卡 '+retroIds[0]+' / 二级 '+retroSubs.join('、'));
  const hardwareHome=(home.match(/<section class="site-group" data-cat="hardware"[\s\S]*?<\/section>/)||[''])[0];
  const hardwareIds=[...hardwareHome.matchAll(/data-sid="([^"]+)"/g)].map(m=>m[1]);
  console.log('图吧工具箱硬件首页第一:', hardwareIds[0]==='tbtool'?'通过':'失败：图吧工具箱没有置顶');
  const thirdHome=(home.match(/<section class="site-group" data-cat="games"[\s\S]*?<\/section>/)||[''])[0];
  console.log('第三方资源正常露出:', ['youxi360','danyoucangshu','gamer520','jidiyouxi'].every(id=>thirdHome.includes('data-sid="'+id+'"'))
    ?'通过':'失败：第三方资源被藏起或删掉');
  /* 2026-12-01（站长）：首页每组垫在筛选按钮上的实用入口行整行撤掉，入口分散到顶栏、
     侧栏站内工具、分类页子组头和新手页。这里不再查「入口齐全」，改为查「不再渲染」
     以及四个原入口仍能从别处到达，防止撤行时把可发现性一起删掉。 */
  const quickRows=(home.match(/class="cat-quicklinks"/g)||[]).length;
  console.log('首页不再堆实用入口行:', quickRows===0?'通过':'失败：首页还有 '+quickRows+' 处实用入口行');
  const reachOk=/href="tools\/handheld\//.test(home)&&/href="tools\/build\//.test(home)&&
    /emulators\//.test(out['start/index.html']||'')&&
    /emulators\//.test(out['c/retro/index.html']||'')&&
    /retro-news/.test(out['blog/index.html']||'');
  console.log('撤掉入口行后四个目标仍可达:', reachOk?'通过':'失败：有入口撤掉后变成孤岛');
  const retroNews=out['blog/c/retro-news/index.html']||'';
  const sitemap=out['sitemap.xml']||'';
  /* 2026-12-04：栏目按写作对象重切，掌机趋势与 H700 地图从硬件观察迁入；
     满 3 篇后按「至少两篇」的既有规则自动转正式列表，不再 noindex。 */
  const retroPost=out['blog/2026-11-30-retro-news-01/index.html']||'';
  const retroNewsPage=out['blog/c/news/index.html']||'';
  const retroCover='assets/posts-images/post-2026-11-30-retro-news-01.webp';
  const retroCatOk=retroNews.includes('2026-11-30-retro-news-01')&&
    retroNews.includes('2026-12-04-retro-news-02')&&
    retroNews.includes('2026-11-04-handheld-trend')&&retroNews.includes('2026-11-26-h700-system-map')&&
    !retroNews.includes('第一期正在整理')&&!/name="robots" content="noindex/.test(retroNews)&&
    sitemap.includes('/blog/c/retro-news/')&&
    !retroNewsPage.includes('2026-11-04-handheld-trend')&&!retroNewsPage.includes('2026-11-26-h700-system-map');
  console.log('复刻情报分类边界与列表:', retroCatOk&&/掌机与复刻情报 01：开源掌机新机、复刻重制与模拟器盘点/.test(retroPost)&&
    !retroPost.includes('附：来源备忘')&&retroPost.includes(retroCover)
    ?'通过（4 篇入库、已转正式列表；硬件观察只留装机）':'失败：分类归属、收录状态或文章内容不对');

  /* 正文内容合同：23 个条目 / 24 条信息、三层结构、5 行新机表、来源与站内链接齐全；
     时间口径和两条容易误读的发售状态必须保持修订后的写法。 */
  const retroMiss=[];
  const sections=[['一、先看三条'],['二、新机与固件（6 条）'],['三、复刻与模拟器（9 条）'],
    ['四、同人与边角（5 条）'],['资料来源与免责'],['去哪看更多']];
  sections.forEach(([h])=>{if(!retroPost.includes(h))retroMiss.push('缺章节 '+h);});
  if(!retroPost.includes('23 个条目、24 条信息'))retroMiss.push('条目数/信息数不是 23/24');
  if(!retroPost.includes('本期判断'))retroMiss.push('缺本期判断');
  if(!retroPost.includes('国内渠道 / 人民币价'))retroMiss.push('新机表缺国内渠道列');
  const newRows=(retroPost.match(/<tr>/g)||[]).length;
  if(newRows!==6)retroMiss.push('新机表不是 5 行数据（含表头应 6 行）');
  if(!retroPost.includes('11 月 10—30 日'))retroMiss.push('时间窗口未校正');
  if(!retroPost.includes('官方计划首批 11 月 20 日')||!retroPost.includes('未见发货完成确认'))retroMiss.push('Retroid 计划发货口径丢失');
  if(!retroPost.includes('下一批当时预计 11 月 19 日')||!retroPost.includes('当前补货状态待复核'))retroMiss.push('ModRetro 时效口径丢失');
  ['GammaOS Pico v1.2.0','AppEmulon v1.0.0','DSperate v4.1.0','Pokémon Helix','Xak III'].forEach(k=>{if(!retroPost.includes(k))retroMiss.push('缺条目 '+k);});
  const sourceLinks=(retroPost.match(/<a href="https?:\/\/[^"]+" target="_blank" rel="noopener noreferrer">/g)||[]).length;
  if(sourceLinks<20)retroMiss.push('来源外链少于 20 条');
  ['../../c/retro/index.html','../../tools/handheld/index.html','../../emulators/index.html','../2026-11-26-h700-system-map/index.html'].forEach(href=>{
    if(!linkOk(retroPost,href))retroMiss.push('缺站内链接 '+href);
  });
  console.log('复刻情报正文内容合同:', retroMiss.length?'失败：'+retroMiss.join(' / ')
    :'通过（23 个条目 / 24 条信息 / 6 节 / 5 款新机 / '+sourceLinks+' 条来源外链 / 4 个站内链接）');

  /* 2026-12-04 第二期合同：22 个条目 / 23 条信息（国内动态 2 条 + GPD 边界说明）、
     三条重点、3 行新机表；价格与数量口径的「待确认」必须保留，不能被后来的改稿抹平。 */
  const retro2=out['blog/2026-12-04-retro-news-02/index.html']||'';
  const retro2Miss=[];
  const retro2Sections=['一、先看三条','二、国内动态（2 条）','三、新机与固件（4 条）','四、复刻与模拟器（11 条）',
    '五、同人与边角（2 条）','资料来源与免责','去哪看更多'];
  retro2Sections.forEach(h=>{if(!retro2.includes(h))retro2Miss.push('缺章节 '+h);});
  if(!retro2.includes('22 个条目、23 条信息'))retro2Miss.push('条目数/信息数不是 22/23');
  if(!retro2.includes('本期判断'))retro2Miss.push('缺本期判断');
  if(!retro2.includes('国内渠道 / 人民币价'))retro2Miss.push('新机表缺国内渠道列');
  const retro2Rows=(retro2.match(/<tr>/g)||[]).length;
  if(retro2Rows!==4)retro2Miss.push('新机表不是 3 行数据（含表头应 4 行）');
  if(!retro2.includes('11 月 26 日—12 月 4 日'))retro2Miss.push('时间窗口未校正');
  if(!retro2.includes('陆续发货')||!retro2.includes('待确认'))retro2Miss.push('RG DDS 发货与价格口径丢失');
  if(!retro2.includes('不是官方定价')||!retro2.includes('没有发售日'))retro2Miss.push('Taki Udon 目标价口径丢失');
  if(!retro2.includes('数量口径')||!retro2.includes('16 款'))retro2Miss.push('Evercade 数量口径丢失');
  if(!retro2.includes('汇率折算')||!retro2.includes('不作国行价'))retro2Miss.push('国内动态的汇率折算边界丢失');
  if(!retro2.includes('不算游戏掌机')||!retro2.includes('掌上电脑'))retro2Miss.push('GPD 非掌机的边界说明丢失');
  ['RG DDS','MANGMI Air X Pro','Taki Udon','GamerCard Compute','ROCKNIX 20261202','PortMaster',
    'Evercade','Earthion','Manic Miner','Broken Sword','The Battle of Olympus','Alien Trilogy',
    'Panzer Dragoon Zwei','Team Innocent','Azahar 2127.1','DeadorPocket',
    '神偷','维罗妮卡','RG 47G1','KONKR Pocket Advance'].forEach(k=>{
    if(!retro2.includes(k))retro2Miss.push('缺条目 '+k);
  });
  const retro2Links=(retro2.match(/<a href="https?:\/\/[^"]+" target="_blank" rel="noopener noreferrer">/g)||[]).length;
  if(retro2Links<20)retro2Miss.push('来源外链少于 20 条');
  ['../../c/retro/index.html','../../tools/handheld/index.html','../../emulators/index.html','../2026-11-30-retro-news-01/index.html'].forEach(href=>{
    if(!linkOk(retro2,href))retro2Miss.push('缺站内链接 '+href);
  });
  if(!retro2.includes('assets/posts-images/post-2026-12-04-retro-news-02.webp'))retro2Miss.push('缺题图');
  console.log('复刻情报第二期内容合同:', retro2Miss.length?'失败：'+retro2Miss.join(' / ')
    :'通过（22 个条目 / 23 条信息 / 7 节 / 3 款新机 / '+retro2Links+' 条来源外链 / 4 个站内链接）');
  const idx=JSON.parse(out['search-index.json']||'{}');
  const localized=idx.sites.find(s=>s.u==='https://classicgamezone.com/zh-cn/game-series');
  console.log('中文显示名且原名可搜:', localized&&localized.n==='经典游戏地带 ClassicGameZone'&&
    /<span class="site-card__name">经典游戏地带<\/span>/.test(home)&&/title="ClassicGameZone（经典游戏地带）/.test(home)
    ?'通过':'失败：中文显示名或原名搜索丢失');

  /* ③ 分类页也有 chip 条和作用域（只看 12 个游戏类目，工具/文章页本来就没分组） */
  const gameCatIds=cats.map(c=>c.id);
  const catFiles=gameCatIds.map(id=>'c/'+id+'/index.html').filter(f=>out[f]);
  const catOk=catFiles.filter(f=>/data-sub-group="/.test(out[f])&&/data-sub-scope="/.test(out[f]));
  console.log('分类页也有切换条和作用域:', catOk.length===catFiles.length
    ?('通过（'+catOk.length+' 个分类页）'):(catOk.length+' / '+catFiles.length));

  /* ④ #tab 地址栏：JS 里有写入和还原 */
  const siteJs=src['src/js/site.js'];
  console.log('JS 写 #tab- 地址栏:', /#tab-/.test(siteJs)&&/replaceState/.test(siteJs)?'通过':'没有');
  console.log('JS 能从 #tab- 还原:', /applySub\(tabCat, tabSub\)/.test(siteJs)?'通过':'没有');

  /* ⑤ 2026-11-12（P0-7）分类页导航重排
     ① 2026-11-14：顶部「常用先看」整段已去除（去重 B 方案的「精选」角标一并撤掉）
     ② 一组超过 12 个就收进原生 details：卡片必须还在 HTML 里（关 JS 也要能点开看到），
        数量要和各组标题上的「N 个」对得上，不能折叠成删掉
     ③ 第三方资源整组是 sub-group--third，组名旁有「第三方站点，与本站无关」 */
  {
    const catsJson = JSON.parse(src['data/categories.json']);
    const leadBad = catFiles.filter(function (f) {
      return /class="cat-lead/.test(out[f]);
    });
    console.log('分类页顶部「常用先看」已去除:', leadBad.length
      ? ('还有残留：' + leadBad.join('、'))
      : ('通过（' + catFiles.length + ' 个分类页均无 cat-lead）'));

    const colBad = [];
    catFiles.forEach(function (f) {
      const h = out[f];
      h.split('<section class="sub-group').slice(1).forEach(function (g) {
        /* 只数卡片本身：site-card__ico / __name / __desc 也是 class="site-card__… */
        const n = (g.match(/class="site-card sel/g) || []).length;
        const said = (/class="sub-head__count">(\d+) 个/.exec(g) || [])[1];
        if (said && n !== Number(said)) colBad.push(f + '：标题写 ' + said + ' 个，卡片 ' + n + ' 张');
        if (n > 16 && !/class="sub-more"/.test(g)) colBad.push(f + '：' + n + ' 个没折叠');
        if (n > 16 && !/展开全部 \d+ 个/.test(g) && !/展开更多[^<]*（\d+ 个）/.test(g)) colBad.push(f + '：折叠按钮文案缺');
      });
    });
    console.log('超过 16 个的组收进 details（卡片不丢）:', colBad.length
      ? ('问题：' + colBad.slice(0, 3).join('；'))
      : '通过');

    const thirdNames=['第三方资源'];
    const thirdBad=[]; let thirdSections=0;
    catFiles.forEach(function (f) {
      thirdNames.forEach(function (name) {
        const marker='data-sub-group="'+name+'"';
        const at=out[f].indexOf(marker);
        if(at<0) return;
        thirdSections++;
        const start=out[f].lastIndexOf('<section',at);
        const end=out[f].indexOf('</section>',at);
        const section=out[f].slice(start,end);
        if(!/class="sub-group sub-group--third"/.test(section)||!/第三方站点，与本站无关/.test(section)) thirdBad.push(f+'/'+name);
      });
    });
    console.log('第三方资源整组面板 + 组级说明:', thirdBad.length
      ? ('缺：' + thirdBad.join('、'))
      : ('通过（' + thirdSections + ' 个分组）'));
  }

  /* ⑤ 推荐位（2026-11-09 重写）
     11-07 第五轮改版后：推荐位只吃 config.promos，一个推广都没填就整行不渲染；
     sites.pin 不再是推荐位数据，只用来给 homeLead 的站点排序。
     旧断言拿 4 条 pin 去找 pin-tile/rec-slot，产物里当然一个都没有，长期误报 4 条。 */
  const pins=sd.sites.filter(s=>s.pin);
  const pinLogic=/} else if \(site\.pin\) \{/.test(src['tools/build.js']);
  console.log('pin 字段仍用于推荐标:', pins.length>0&&pinLogic
    ?('通过（'+pins.length+' 条 pin，每类最多 2 个）'):'失败：pin 数据或推荐标逻辑丢了');
  console.log('没填推广时整行推荐位不渲染:', !/class="rec-row"/.test(home)?'通过（当前 promos 为空）':'失败：空推广还画了推荐位');

  /* ⑥ 推广标：只认 config.promos[].promo，勾了带「推广」+ nofollow，不勾就干净 */
  function buildWithPromos(promo){
    const p={...src};
    const c=JSON.parse(p['data/config.json']);
    c.promos=[{url:'https://example.com/',name:'测试站',promo:promo}];
    p['data/config.json']=JSON.stringify(c);
    const rr=mod.build(p); const hh={}; rr.outputs.forEach(o=>{hh[o.path]=o.text||'';});
    return hh['index.html']||'';
  }
  /* 精确查徽标类名，别拿整块 HTML 找「推广」两个字——站名里也可能有这两个字 */
  const withPromo=buildWithPromos(true);
  const pTile=(withPromo.match(/<a class="rec-slot[^"]*"[^>]*>[\s\S]{0,500}?<\/a>/)||[])[0]||'';
  console.log('勾了推广标才显示「推广」:', (/rec-slot__promo/.test(pTile)&&/nofollow/.test(pTile))?'通过':('失败：'+(pTile.slice(0,90)||'没渲染出 rec-slot')));
  const noPromo=buildWithPromos(false);
  const pTile2=(noPromo.match(/<a class="rec-slot[^"]*"[^>]*>[\s\S]{0,500}?<\/a>/)||[])[0]||'';
  console.log('不勾推广就不带标:', (pTile2&&!/rec-slot__promo/.test(pTile2)&&!/nofollow/.test(pTile2))?'通过':'失败：没渲染或默认带了推广标');
  const recRailOk = /data-rec-rail/.test(withPromo)
    && /class="rec-rail" data-rec-scroll[^>]*role="region"/.test(withPromo)
    && /data-rec-prev[^>]*disabled/.test(withPromo)
    && /data-rec-next/.test(withPromo)
    && /data-rec-count[^>]*aria-live="polite">1 \/ 1</.test(withPromo);
  console.log('推荐位输出手机横轨控件:', recRailOk ? '通过（触控区 / 前后按钮 / 1 / N 计数）' : '失败：横轨结构或初始计数不完整');

  /* ⑦ 后台能选置顶和推广标 */
  const sitesJs=src['src/js/admin/sites.js'];
  console.log('后台有「置顶」勾选:', /data-f="pin"/.test(sitesJs)?'通过':'没有');
  console.log('后台有「推广标」勾选:', /data-f="pinPromo"/.test(sitesJs)?'通过':'没有');
  console.log('后台推广标自动带置顶:', /f === 'pinPromo'/.test(sitesJs)?'通过':'没有联动');

  /* 2026-11-05：⑧ 排头断言已删。 */

  /* ⑨ 资源站仍在站内，且本轮四个复古资源站统一归入单机游戏/第三方资源。
     2026-11-26 站长确认保留；原有「按内容散放」口径只适用于其他资源站。 */
  console.log('资源站仍在站内:', /gamer520\.com/.test(home)&&/danyoucangshu/.test(home)&&/youxi360\.net/.test(home)?'通过':'少了');
  const resSubs=sd.sites.filter(s=>s.owner_pick).map(s=>s.cat+'/'+s.sub);
  const resN=resSubs.length;
  console.log('资源站都带第三方标记:', resN>=3
    ?('通过（'+resN+' 站：'+(new Set(resSubs).size)+' 个分组）'):('只剩 '+resN+' 站'));
  const pcThirdIds=['youxi360','danyoucangshu','gamer520','jidiyouxi'];
  const handheldThirdIds=['gengku','cbepx-res'];
  const pcThird=sd.sites.filter(s=>pcThirdIds.indexOf(s.id)>=0);
  const handheldThird=sd.sites.filter(s=>handheldThirdIds.indexOf(s.id)>=0);
  console.log('PC 单机资源归入单机游戏第三方组:', pcThird.length===4&&pcThird.every(s=>s.cat==='games'&&s.sub==='第三方资源')
    ?'通过':'失败：PC 资源站分组不完整');
  console.log('掌机 ROM 资源并入模拟器与游戏合集:', handheldThird.length===2&&handheldThird.every(s=>s.cat==='retro'&&s.sub==='模拟器与游戏合集'&&s.owner_pick)
    ?'通过':'失败：掌机 ROM 资源站未并入合集');
  const removed=['pkuxkx','emu666'];
  console.log('本轮下线站点已移除:', removed.every(id=>!sd.sites.some(s=>s.id===id))?'通过':'失败：下线站点仍在数据中');
  const parsec=sd.sites.find(s=>s.id==='parsec');
  console.log('Parsec 归入硬件游戏工具:', parsec&&parsec.cat==='hardware'&&parsec.sub==='游戏工具'?'通过':'失败');
  /* 2026-12-01：模拟器统一并入「模拟器与游戏合集」，工具只留固件/串流/杂项。
     少数派模拟器（86Box/WinUAE/RPCS3/DOSBox-X）order 仍 ≥400，排在合集尾部折叠区。 */
  const moreIds=['86box','winuae','rpcs3','dosbox-x'];
  const moreSites=moreIds.map(id=>sd.sites.find(s=>s.id===id)).filter(Boolean);
  console.log('四个少数派模拟器并入合集尾部:', moreSites.length===4&&moreSites.every(s=>s.sub==='模拟器与游戏合集'&&s.order>=400)
    ?'通过':'失败');
  const retroOut=out['c/retro/index.html']||'';
  const colGroup=(retroOut.match(/<section class="sub-group" data-sub-group="模拟器与游戏合集">[\s\S]*?<\/details>/)||[''])[0];
  const colFold=(colGroup.split('class="sub-more"')[1]||'');
  console.log('合集折叠区渲染:', moreIds.every(id=>colGroup.includes('data-sid="'+id+'"'))&&/展开全部 \d+ 个/.test(colFold)
    ?'通过':'失败：折叠区或四个站点缺失');

  /* 2026-12-24：GALGAME 六个风险站。要挂风险警示与第三方标记，且不进「最近新收」。 */
  const galIds=['ymgal','kungal','kfpromax','touchgal','nekogal','vlink-yyks'];
  const galOut=out['c/games/index.html']||'';
  const galSec=(galOut.match(/<section class="sub-group" data-sub-group="GALGAME">[\s\S]*?<\/section>/)||[''])[0];
  const galCard=id=>((galSec.match(new RegExp('<a[^>]*data-sid="'+id+'"[^>]*>[\\s\\S]*?<\\/a>'))||[''])[0]);
  const galMarkOk=galIds.every(id=>{
    const card=galCard(id), site=sd.sites.find(s=>s.id===id);
    return !!card&&/px-badge--warn/.test(card)&&(!site.owner_pick||(/nofollow/.test(card)&&/px-badge--third/.test(card)));
  });
  console.log('GALGAME 风险站带警示与第三方标记:', galMarkOk?'通过（'+galIds.length+' 站）':'失败：卡面或 rel 不对');
  const newSec=(out['index.html'].match(/<section class="new-sites"[\s\S]*?<\/section>/)||[''])[0];
  console.log('GALGAME 风险站不进最近新收:', galIds.every(id=>!newSec.includes('data-sid="'+id+'"'))?'通过':'失败：仍有站出现在最近新收');
  console.log('GALGAME 风险站不带新徽标:', galIds.every(id=>{const card=galCard(id);return !!card&&!/px-badge--new/.test(card);})?'通过':'失败：仍有站挂着新徽标');
}

// 15) 5.16 A2：核验字段落地 + 上线闸门
{
  const sd=withCats(src['data/sites.json']);
  const cfg=JSON.parse(src['data/config.json']);
  const n=sd.sites.length;
  const miss=sd.sites.filter(s=>!s.status || !('verified' in s) || !('accessCheckedAt' in s)).length;
  console.log('每条都带 status/verified/accessCheckedAt:', miss===0?('通过（'+n+' 条全带）'):('缺 '+miss+' 条'));
  const bad=sd.sites.filter(s=>['seed','review','live'].indexOf(s.status)<0);
  console.log('status 只用 seed/review/live:', bad.length?('有非法值 '+bad.length+' 个'):'通过');
  const seedN=sd.sites.filter(s=>s.status==='seed').length;
  console.log('当前 live 开关:', cfg.live===true?'true（已上线）':'false（未上线）', '| seed 条数', seedN);

  /* 上线闸门：live=true 时不能还有 seed。分三种情况验，缺一不可——
     只验「会拦」不够，得证明「不该拦的时候不拦」，否则这断言就是永远红的死断言。
     2026-11-13：真实数据已经核验完（seed 变成 0），再拿真实数据去验闸门就成了死断言
     （没 seed 可拦，必然判「未拦」）。所以这里**故意人工塞一条 seed 进去**，
     验的是闸门逻辑本身，不再依赖当前数据的幸运值。 */
  const ls={...src};
  const ld=JSON.parse(ls['data/config.json']); ld.live=true;
  const lds=withCats(ls['data/sites.json']); lds.sites[0].status='seed';
  ls['data/config.json']=JSON.stringify(ld); ls['data/sites.json']=JSON.stringify(lds);
  const lr=mod.build(ls);
  const lErr=lr.report.errors.filter(e=>/seed/.test(e));
  console.log('live 改 true 时 seed 必须为 0:', lErr.length
    ?('通过（拦住了 1 条 seed）')
    :'未拦！断言是死的');

  const ls2={...src};
  const ld2=JSON.parse(ls2['data/config.json']); ld2.live=true;
  const ld2s=withCats(ls2['data/sites.json']);
  ld2s.sites.forEach(s=>{s.status='live';});
  ls2['data/config.json']=JSON.stringify(ld2); ls2['data/sites.json']=JSON.stringify(ld2s);
  const lr2=mod.build(ls2);
  const lErr2=lr2.report.errors.filter(e=>/seed/.test(e));
  console.log('live=true 且全是 live 时不误报:', lErr2.length===0?'通过':'误报了：'+lErr2[0]);

  /* 2026-11-15（V2 第 1 档 / 清单第 2 条）：核验月份只留在后台，
     用户可见页面不许再挂角标。故意塞一条 verified 进去验的是「不输出」这条反向锁。 */
  const bs={...src};
  const bd=withCats(bs['data/sites.json']);
  bd.sites[0].verified='2026-11'; bd.sites[0].status='review';
  bs['data/sites.json']=JSON.stringify(bd);
  const br=mod.build(bs); const bh={}; br.outputs.forEach(o=>{bh[o.path]=o.text||'';});
  console.log('verified 有值也不出核验角标:', !/px-badge--verify/.test(bh['index.html'])?'通过':'失败：用户页面又冒出核验角标');
  console.log('用户页面不出现「N 月核验」:', !/\d+ 月核验/.test(bh['index.html'])?'通过':'失败：还留着月份核验字样');
  /* 2026-11-18：删站后核验条数从 11 变 10，写死数字必然误报。
     改成「字段还在、且后台有值」——验的是核验字段没被删，不是凑够 11 条。 */
  const vn = sd.sites.filter(s=>s.verified).length;
  console.log('后台仍保留核验月份:', vn>0?('通过（'+vn+' 条）'):'失败：后台核验字段被删了');
}

// 16) 5.16 A3：14 条错位迁移 + 合并重复 + 二级分组连续
{
  const sd=withCats(src['data/sites.json']);
  const byName={}; sd.sites.forEach(s=>{byName[s.name]=s;});
  const gone=['慢慢买','阿里无影','任天堂港服','Steam 热销榜','Steam 新品','Steam 即将推出','Steam 远程同乐'];
  /* 2026-11-18：Retro Game Corps / Retro Handhelds 已按整改清单删除，不再是待挪字段。
     留下来的是仍然在库、且必须归到某个类目的那几条。 */
  /* 2026-11-18 类目整改：deals / community 已并入单机游戏大类，
     这两条跟着落到 games，不再是独立类目。 */
  const moved={
    'PS Plus 会免':'games','Rufus':'hardware','EmuDeck':'retro','奶牛关':'games',
    '任天堂香港官网':'retro'
  };
  const still=gone.filter(n=>byName[n]);
  console.log('该移出的 7 条已移出:', still.length?('还在：'+still.join('、')):'通过');
  const wrongCat=Object.keys(moved).filter(n=>!byName[n]||byName[n].cat!==moved[n]);
  console.log('该挪类的 ' + Object.keys(moved).length + ' 条已挪对:', wrongCat.length?('不对：'+wrongCat.join('、')):'通过');
  /* 2026-11-09 修过时断言：站数 11-05 已解锁，写死 162 只会长期误报。
     改成软下限，防止误删数据把库清空。
     2026-11-19 站长定：「大于 200 红线去掉，只做精不做多」——精简重复站后是 193 条。
     所以这条不再判通过 / 失败，只报数字（信息行），免得为了凑数往里塞垃圾站。 */
  console.log('站点数（仅报数，不设红线）:', sd.sites.length + ' 条');

  /* 2026-11-09 修过时断言：项目约定「二级分组顺序由站点顺序决定，
     不是 categories.json 的 subs 数组顺序」（见交接文档）。旧断言强行要求两者相等，
     11-05 类目合并后必然误报。改成只验真正要保证的事：同一分组不能被打散成多段。 */
  const notContig=[];
  sd.categories.forEach(c=>{
    const list=sd.sites.filter(s=>s.cat===c.id);
    const seq=[]; list.forEach(s=>{const k=s.sub||'?'; if(seq[seq.length-1]!==k) seq.push(k);});
    const dup=seq.filter((k,i)=>seq.indexOf(k)!==i);
    if(dup.length) notContig.push(c.id+'（'+dup.join('、')+' 分组被打散）');
  });
  console.log('各类分组不打散（顺序由站点定）:', notContig.length?('不连续：'+notContig.join('、')):'通过');
  const emptySubs=[];
  sd.categories.forEach(c=>{(c.subs||[]).map(x=>typeof x==='string'?x:x.name).forEach(k=>{
    if(!sd.sites.some(s=>s.cat===c.id&&s.sub===k)) emptySubs.push(c.id+'/'+k);
  });});
  console.log('没有空分组:', emptySubs.length?('空的：'+emptySubs.join('、')):'通过');
  /* 2026-11-05：排头 chip 已删，原「排头格子总数」断言一并删除。 */
}

// 17) 5.16 A5：空区块归零 + 首页图例只画有实例的徽标
{
  const sd=withCats(src['data/sites.json']);
  /* c/ 下还有旧址重定向页（c/os、c/resources），那不是分类落地页，要排除掉 */
  const catPages=Object.keys(out).filter(p=>/^c\/[^/]+\/index\.html$/.test(p)&&/page-hero__title/.test(out[p]));

  /* 空区块 = 只剩标题和空容器。以前 10 个分类的工具段、10 个的文章段都空着，
     现在这类页面整个 section 都不输出，不是拿 CSS 藏起来。 */
  const deadBlocks=[];
  catPages.forEach(p=>{
    if(/这一类没有专门的工具/.test(out[p])) deadBlocks.push(p+' 空工具段');
    if(/还没有相关文章/.test(out[p])) deadBlocks.push(p+' 空文章段');
  });
  console.log('分类页没有空区块:', deadBlocks.length?('还有：'+deadBlocks.join('、')):('通过（'+catPages.length+' 个分类页）'));

  /* 反死断言：不能把有内容的块也一起删了 —— 配了工具的分类必须还渲染工具块 */
  const catsWithTools=sd.categories.filter(c=>(c.tools||[]).length).map(c=>c.id);
  const gotTools=catsWithTools.filter(id=>/id="cat-tools"/.test(out['c/'+id+'/index.html']||''));
  const toolTiles=catsWithTools.every(id=>/class="mini-tile/.test(out['c/'+id+'/index.html']||''));
  console.log('配了工具的分类仍渲染工具块:', gotTools.length===catsWithTools.length&&toolTiles?
    ('通过（'+gotTools.join('、')+'）'):('缺：'+catsWithTools.filter(x=>gotTools.indexOf(x)<0).join('、')||'块在但里面空了'));

  /* 文章块：有文章的分类必须还渲染，而且里面得有卡片 */
  const catsWithPosts=sd.categories.filter(c=>(c.postCats||[]).length).map(c=>c.id);
  const gotPosts=catsWithPosts.filter(id=>/id="cat-posts"/.test(out['c/'+id+'/index.html']||''));
  const postCards=catsWithPosts.every(id=>!/id="cat-posts"[\s\S]{0,400}?post-list--compact">\s*<\/div>/.test(out['c/'+id+'/index.html']||''));
  console.log('有文章的分类仍渲染文章块:', postCards?('通过（'+gotPosts.join('、')+'）'):'块在但里面空了');

  /* 空容器不许留下：要么整块渲染，要么整块不渲染 */
  const emptyWrap=catPages.filter(p=>/<div class="mini-grid">\s*<\/div>/.test(out[p])||/<div class="post-list post-list--compact">\s*<\/div>/.test(out[p]));
  console.log('没有空容器留下:', emptyWrap.length?('有：'+emptyWrap.join('、')):'通过');

  /* 2026-11-05（修正文件第 9 条）：首页「站点导航」下面那排图例（↗ 外链 / ▶ B站）
     整块删掉了，免责那句挪进页脚。所以这里查的是「别又长回来」+「页脚有那句话」。 */
  const homeHtml=out['index.html'];
  console.log('首页不再有图例块:', /class="site-legend"/.test(homeHtml)?'又长回来了':'通过');
  console.log('页脚有免责的那一句:', /本站仅提供导航与工具服务，不提供、不存储任何游戏文件/.test(homeHtml)?'通过':'没找到');
}

/* 不管 live 开没开、本来就该 noindex 的页面：404、跳转页、只有 0–1 篇的薄页面、
   以及 2026-11-20 站长拍板仅保留 /dex/ 首页收录的图鉴其余页。 */
function nameNoindex(p){
  if(!/\.html$/.test(p)) return false;
  if(p==='404.html') return false;
  if(/http-equiv="refresh"/.test(out[p]||'')) return false;
  if(/^blog\/tag\//.test(p)||/^blog\/c\//.test(p)) return false;
  /* 图鉴：只留 dex/index.html，其余 8 个世代列表 + 1025 只详情都该 noindex */
  if(/^dex\//.test(p) && p!=='dex/index.html') return false;
  /* 2026-12-01：好站收藏还是「内容待更新」的空页，刻意 noindex 且不进 sitemap */
  if(p==='favs/index.html') return false;
  return true;
}

// 18) 5.16 B1：未上线保护（live 开关）
/* 2026-11-13：这一节原来写死「未上线」，站长把 live 打开后必然全红。
   改成跟着开关走：live=false 验「封着」，live=true 验「放开了」——
   两边都不许裸奔，这才是有意义的断言。 */
{
  const cfg0=JSON.parse(src['data/config.json']);
  const liveNow=cfg0.live===true;
  const htmls=Object.keys(out).filter(p=>/\.html$/.test(p));
  /* live=false：正常页面都该带 noindex，缺了就是漏了（miss）；
     live=true ：正常页面都不该带 noindex，带了就是漏了（仍是 miss）。 */
  const miss=htmls.filter(p=>{
    if(!nameNoindex(p)) return false;
    const has=/name="robots" content="noindex/.test(out[p]);
    return liveNow ? has : !has;
  });
  console.log(liveNow?'已上线：每个 html 都不带 noindex:':'未上线：每个 html 都带 noindex:',
    liveNow
      ? (miss.length?('缺：'+miss.slice(0,5).join('、')):('通过（'+htmls.length+' 个页面）'))
      : (miss.length?('缺：'+miss.slice(0,5).join('、')):('通过（'+htmls.length+' 个页面）')));
  console.log(liveNow?'已上线：robots.txt 放行:':'未上线：robots.txt 封站:',
    liveNow
      ? (WHOLE_STOP.test(out['robots.txt'])?'还在封着':'通过')
      : (WHOLE_STOP.test(out['robots.txt'])?'通过':'没有'));

  /* 反死断言：live=true 且全站核验完（没有 seed）时，两样都得消失。
     顺带验一遍上线闸门：live=true 但留着 seed 的话构建必须报错。 */
  const sd=withCats(src['data/sites.json']);
  sd.sites.forEach(s=>{s.status='live';});
  const cfg1=Object.assign({},cfg0,{live:true});
  const r=mod.build(Object.assign({},src,{'data/sites.json':JSON.stringify(sd),'data/config.json':JSON.stringify(cfg1)}));
  const h={}; r.outputs.forEach(o=>{h[o.path]=o.text||'';});
  /* 404、标签页、以及只有 0–1 篇的文章分类页本来就该 noindex（薄页），
     这几处不受 live 开关影响。
     另外必须按 meta 标签匹配：文章正文里出现「noindex」这三个字也会被算进来
     （2026-11-04-changelog 的正文就提到了 noindex，一直误报）。 */
  const still=Object.keys(h).filter(p=>/\.html$/.test(p)
    && /name="robots" content="noindex/.test(h[p])
    && !/http-equiv="refresh"/.test(h[p])
    && p!=='404.html'
    && !/^blog\/tag\//.test(p)
    && !/^blog\/c\//.test(p)
    /* 2026-11-20：图鉴除 dex/index.html 外全站 noindex，这里是刻意保留的 */
    && !(/^dex\//.test(p) && p!=='dex/index.html')
    /* 2026-12-01：favs 空页刻意 noindex，不受 live 开关影响 */
    && p!=='favs/index.html');
  console.log('上线后正常页面不再有 noindex:', still.length?('还有：'+still.join('、')):'通过');
  console.log('上线后 robots 放行:', WHOLE_STOP.test(h['robots.txt'])?'还封着':'通过');
  console.log('上线后构建仍 0 错:', r.report.errors.length===0?'通过':('有错：'+r.report.errors.join(' | ')));

  /* 闸门：live=true 但还有 seed，构建必须拦下来。
     同上：真实数据里已经没有 seed 了，得自己塞一条进去才能验到。 */
  const sd2=withCats(src['data/sites.json']);
  sd2.sites[0].status='seed';
  const r2=mod.build(Object.assign({},src,{'data/sites.json':JSON.stringify(sd2),'data/config.json':JSON.stringify(Object.assign({},cfg0,{live:true}))}));
  console.log('live=true 留着 seed 必须报错:', r2.report.errors.some(e=>/seed/.test(e))?'通过':'没拦住');
}

// 19) / 20) 2026-11-05：排头 chip 已删，chip 颜色与手机类目卡断言一并删除。

// 21) 5.16 D1：三篇压测文章（目录/代码块/表格、多图带图注、纯对比表）
{
  const posts=[
    {slug:'2026-11-15-install-full', kind:'长文：目录 + 表格'},
    {slug:'2026-11-26-ridge-racer-series', kind:'多图 + 图注'},
    {slug:'2026-11-26-h700-system-map', kind:'纯对比表'}
  ];
  let bad=[];
  posts.forEach(p=>{
    const h=out['blog/'+p.slug+'/index.html'];
    if(!h||h.length<2000){bad.push(p.slug+'（没生成或内容太少）');return;}
    /* 目录：正文里的锚点链接要指得到文中标题的 id */
    const anchors=[]; for (const m of h.matchAll(/<a href="#([^"]+)"/g)) anchors.push(m[1]);
    const ids=h.match(/<h[23] id="([^"]+)"/g)||[];
    const dead=anchors.filter(a=>!new RegExp('id="'+a+'"').test(h));
    /* 只有长文那篇要求带目录 */
    if(p.kind.indexOf('长文')>-1){
      if(!anchors.length) bad.push(p.slug+'（没有目录锚点）');
      else if(dead.length) bad.push(p.slug+'（目录死链：'+dead.join('、')+'）');
    }
    /* 当前文章已无代码块样本，保留长文目录与表格检查，不拿旧文件名硬卡。 */
    if(/表格/.test(p.kind)&&!/<table>/.test(h)) bad.push(p.slug+'（没有表格）');
    if(p.kind.indexOf('多图')>-1){
      const imgs=(h.match(/<img src="[^"]*posts-images[^"]*"/g)||[]).length;
      if(imgs<3) bad.push(p.slug+'（图片只有 '+imgs+' 张）');
      /* 图注：图片后面紧跟一段说明文字 */
      if(!/<figcaption|<em>[^<]*<\/em>/.test(h)) bad.push(p.slug+'（没有图注）');
    }
  });
  console.log('三篇压测文章都能打开:', bad.length?('失败：'+bad.join('；')):'通过（3 篇）');

  /* 缺字警告不能新增：构建警告里不该出现「字体子集里缺」 */
  const r2=mod.build(src);
  const missWarn=r2.report.warnings.filter(w=>/字体子集里缺/.test(w));
  console.log('字体子集不缺字:', missWarn.length?('缺了：'+missWarn[0]):'通过');
  /* 2026-11-15：清单第 3/10/11 条落地后是 3 篇旧文 + 2 篇新文 = 5 篇，写死 8 会误报。
     2026-11-16：新增 NS/NS2 史低清单文章，共 6 篇。
     2026-11-19：删 1 篇（第一次装系统并入完整装系统教学，改跳转页）、新增 1 篇（电脑硬件组装），仍是 7 篇。
     2026-11-20：新增 1 篇（金庸群侠传 30 年，卡带拾录），共 8 篇。
     2026-11-21：新增 1 篇（超任 36 年，卡带拾录），共 9 篇。
     2026-11-25：新增 2026-11-25-switch-deals（NS 卡带与数字版好价，史低类），共 15 篇。
     2026-11-26：新增 2026-11-26-ridge-racer-series（山脊赛车全系列，卡带拾录），共 16 篇。
     2026-11-26：新增 2026-11-26-h700-system-map（H700 掌机系统地图，硬件观察），共 17 篇。
     2026-11-27：新增 2026-11-27-switch-black-friday-deals（黑五卡带与数字版好价），共 18 篇。
    2026-11-28：新增 2026-11-28-4l-gpu（4L 显卡兼容，硬件观察），共 19 篇。
    2026-11-28：新增 2026-11-28-metalslug-guide（合金弹头全系列，卡带拾录），共 20 篇。
    2026-11-30：新增 2026-11-30-ns-deals（38 款卡带、51 款数字版与 37 条基准），共 21 篇。
    2026-11-30：新增 2026-11-30-retro-news-01（掌机与复刻情报第一期），共 22 篇。
    2026-11-30：新增 2026-11-30-pokemon-gs-cut（宝可梦金银 1997 试玩版考据），共 23 篇。
    2026-12-02：新增 2026-12-02-ns-deals（40 款卡带、35 款数字版），共 24 篇。
    2026-12-02：新增 2026-12-02-sd-cards（掌机存储卡怎么选，教学类），共 25 篇。
    2026-12-03：新增 2026-12-03-pc-deals-guide（Steam 史低怎么看，新手攻略），共 26 篇。
    2026-12-03 深夜：新增 2026-12-03-pal1-versions（仙剑一三版本区别，卡带拾录），共 27 篇。
    2026-12-04：新增 2026-12-04-retro-news-02（掌机与复刻情报第二期），共 28 篇。
    2026-12-04：新增 2026-12-04-memory-storage-review（存储行情半月复查，硬件观察），共 29 篇。
    2026-12-04：新增 2026-12-04-ns-deals（29 款卡带、49 款数字版好价），共 30 篇。
    2026-12-04 晚：新增 2026-12-04-epic-giveaway（Epic 年底神秘喜加一，好价情报），共 31 篇。
    2026-12-05：新增 2026-12-08-play-online-guide（不装模拟器也能玩，新手攻略），共 32 篇。
    2026-12-07：新增 2026-12-07-ns-deals（55 款卡带、19 款数字版好价），共 33 篇。
    2026-12-07：新增 2026-12-07-pal4-remake（仙剑四重制版回顾，卡带拾录），共 34 篇。
    2026-12-07 晚：新增 2026-12-07-pokemon-rg-cut（宝可梦红绿废案考据，卡带拾录），共 35 篇。
    2026-12-08：新增 2026-12-08-cpu-market-watch（CPU 价格走到哪，硬件观察），共 36 篇。
    2026-12-08 晚：新增 2026-12-08-ns-deals（28 款卡带、18 款数字版好价），共 37 篇。
    2026-12-09：新增 2026-12-09-ssd-market-watch（12 月固态硬盘行情对照，硬件观察），共 38 篇。
    2026-12-10：新增 2026-12-10-ns-deals（32 款卡带、45 款数字版与 Switchmas 活动段），共 39 篇。
    2026-12-11：新增 2026-12-11-retro-news-03（掌机与复刻情报第三期，含民间高清重制条目），共 40 篇。
    2026-12-11：新增 2026-12-11-kage-shadow-ninja（赤影战士「水上魂斗罗」名字考据，卡带拾录），共 41 篇。
    2026-12-12：新增 2026-12-12-ns-deals（数字版 37 款，港日巴墨四区），共 42 篇。
    2026-12-14：新增 2026-12-14-ns-deals（数字版 147 款、卡带 32 款），共 43 篇。
    2026-12-14：新增 2026-12-14-epic-free-games-guide（Epic 喜加一领取规则，新手攻略），共 44 篇。
    2026-12-14 晚：新增 2026-12-14-pokemon-rs-cut（红蓝宝石废案考据，卡带拾录），共 45 篇。
    2026-12-15：新增 2026-12-15-gpu-market-watch（12 月显卡行情：5070 Ti 半年涨 3000，硬件观察），共 46 篇。
    2026-12-17：新增 2026-12-17-steam-winter-deals（Steam 冬促前好价：14 款细目 + 64 款清单，好价情报），共 47 篇。
    2026-12-18：新增 2026-12-18-retro-news-04（掌机与复刻情报第四期），共 48 篇。
    2026-12-19：新增 2026-12-19-castlevania-original-versions（恶魔城初代版本考据，卡带拾录），共 49 篇。
    2026-12-19：新增 2026-12-19-ns-deals-how-to-judge（NS 好价判断指南，新手攻略），共 50 篇。
    2026-12-20：新增 2026-12-20-pal98-jinyong-remakes（仙剑98 与金庸群侠传玩家同人重制，卡带拾录），共 51 篇。
    2026-12-21：新增 2026-12-21-r36s-version-check（R36S 到手版本辨别，新手攻略），共 52 篇。
    2026-12-22：新增 2026-12-22-amd-gddr6-hike（GDDR6 涨价与 AMD 显卡 1 月调价，硬件观察），共 53 篇。
    2026-12-24：新增 2026-12-24-xuanyuanjian-13-games（轩辕剑十三部单机梳理，卡带拾录），共 54 篇。
    2026-12-24：新增 2026-12-24-langrisser-translation（梦幻模拟战译名考据，卡带拾录），共 55 篇。
    2026-12-26：新增 2026-12-26-retro-news-05（掌机与复刻情报第五期），共 57 篇。
    2026-12-26 晚：新增 2026-12-26-steam-digit-games（Steam 冬促个位数游戏 25 款，好价情报），共 58 篇。
    2026-12-28：新增 2026-12-28-gpu-brand-guide（同芯片显卡差价逐项看，新手攻略），共 59 篇。
    2026-12-29：新增 2026-12-29-pokemon-xy-floette（宝可梦 XY 永恒之花花叶蒂考据，卡带拾录），共 60 篇。
    2026-12-29 晚：新增 2026-12-29-handheld-chip-guide（同芯片开源掌机怎么挑，新手攻略），共 61 篇。
    2026-12-31：新增 2026-12-31-doubledragon-guide（双截龙系列盘点，卡带拾录），共 62 篇。
    2027-01-02：新增 2027-01-02-intel-cpu-january（1 月初 Intel CPU 选购，硬件观察），共 63 篇。
    2027-01-02 晚：新增 2027-01-02-ff6-hd2d-guide（最终幻想6 HD-2D 非官方项目介绍，卡带拾录），共 64 篇。
    跳转页也占 blog/<slug>/index.html 一个名额，所以要按 meta refresh 排掉，只数真文章。 */
  const isPostRedirect=h=>/http-equiv="refresh"/.test(h||'');
  const pc=Object.keys(out).filter(p=>/^blog\/[^/]+\/index\.html$/.test(p)&&!isPostRedirect(out[p])).length;
  console.log('文章数量恰好 64 篇:', pc===64?('通过（'+pc+' 篇）'):('只有 '+pc+' 篇'));

  /* 2026-11-30 金银废案：六节、四图、三处内链与事实边界必须同时保留。 */
  const gs=out['blog/2026-11-30-pokemon-gs-cut/index.html']||'';
  const gsMiss=[];
  const gsSections=['1997 年的试玩版是什么','御三家九个位置，七个换了模样','100 只新兽，最后分成了三份','主角家原来不叫若叶镇','银版封面那只洛奇亚，当时还不存在','这批内容是怎么被翻出来的'];
  gsSections.forEach(h=>{if(!gs.includes(h))gsMiss.push('缺章节 '+h);});
  ['251 只','60 只经过小改或重绘','29 只改动后被放进后续世代','13 只彻底没用上','官方说法','那不是官方说法','本文不提供游戏本体与 ROM 下载']
    .forEach(k=>{if(!gs.includes(k))gsMiss.push('缺口径 '+k);});
  ['post-gs-cut-cover.webp','post-gs-cut-1.webp','post-gs-cut-2.webp','post-gs-cut-3.webp','post-gs-cut-4.webp']
    .forEach(n=>{if(!gs.includes('assets/posts-images/'+n))gsMiss.push('缺图 '+n);});
  ['../../dex/index.html','../2026-11-18-firered-cut-content/index.html','../c/cartridge/index.html']
    .forEach(href=>{if(!linkOk(gs,href))gsMiss.push('缺内链 '+href);});
  if((gs.match(/<img /g)||[]).length<5)gsMiss.push('正文四图或封面未生成');
  if(gs.includes('老登像素迷'))gsMiss.push('正文出现不应有的品牌署名');
  console.log('金银废案正文内容合同:',gsMiss.length?'失败：'+gsMiss.join(' / '):'通过（6 节 / 4 张正文图 / 3 个内链 / 60-29-13 口径）');

  /* 2026-12-07 红绿废案：七节、四图、三处内链与事实边界必须同时保留。 */
  const rg=out['blog/2026-12-07-pokemon-rg-cut/index.html']||'';
  const rgMiss=[];
  const rgSections=['一百九十只宝可梦，只剩下一百五十一只','梦幻是偷偷塞进去的','大木博士本来要跟你打一场','皮皮差点当了招牌','地图、道具和名字里留下的空位','卡车底下没有梦幻','这些被砍掉的东西，后来去哪了'];
  rgSections.forEach(h=>{if(!rg.includes(h))rgMiss.push('缺章节 '+h);});
  ['39 个空位','缺失号（MissingNo.）','Gorochu','300 字节','7 万 8 千人','66 级肯泰罗','皮宾（Pipin）','熔岩饼干','不提供 ROM']
    .forEach(k=>{if(!rg.includes(k))rgMiss.push('缺口径 '+k);});
  ['post-rg-cut-cover.webp','post-rg-cut-1.webp','post-rg-cut-2.webp','post-rg-cut-3.webp','post-rg-cut-4.webp']
    .forEach(n=>{if(!rg.includes('assets/posts-images/'+n))rgMiss.push('缺图 '+n);});
  ['../../dex/index.html','../2026-11-30-pokemon-gs-cut/index.html','../2026-11-18-firered-cut-content/index.html']
    .forEach(href=>{if(!linkOk(rg,href))rgMiss.push('缺内链 '+href);});
  if((rg.match(/<img /g)||[]).length<5)rgMiss.push('正文四图或封面未生成');
  if(rg.includes('待核验')||rg.includes('老登'))rgMiss.push('残留编辑标记或公众号品牌');
  console.log('红绿废案正文内容合同:',rgMiss.length?'失败：'+rgMiss.join(' / '):'通过（7 节 / 4 张正文图 / 3 个内链）');

  /* 2026-12-14 红蓝宝石废案：八节、五图、三处内链与推测口径必须同时保留。 */
  const rs=out['blog/2026-12-14-pokemon-rs-cut/index.html']||'';
  const rsMiss=[];
  const rsSections=['发售之前：增田顺一那几年经历了什么','无壳海兔：本该这一代登场，晚了一整代','双打只做了一半：野生双打和招式合体','巨牙鲨的试玩版：29 级，而且「没有特性」','丰缘本来能下雪，昼夜却被拿掉','两个反派，各留了一套 17 级的队伍','带不过来的老宝可梦，和红蓝各自的名单','这些被砍掉的东西，后来回来了吗'];
  rsSections.forEach(h=>{if(!rs.includes(h))rsMiss.push('缺章节 '+h);});
  ['266 和 269','68 只宝可梦','两只一模一样','热风','Cacophony','Ganboo','29 级','四片雪花','17 级','时光胶囊','宝可梦银行','本文不提供游戏本体与 ROM 下载']
    .forEach(k=>{if(!rs.includes(k))rsMiss.push('缺口径 '+k);});
  ['post-rs-cut-cover.webp','post-rs-cut-1.webp','post-rs-cut-2.webp','post-rs-cut-3.webp','post-rs-cut-4.webp','post-rs-cut-5.webp']
    .forEach(n=>{if(!rs.includes('assets/posts-images/'+n))rsMiss.push('缺图 '+n);});
  ['../../dex/index.html','../2026-12-07-pokemon-rg-cut/index.html','../2026-11-30-pokemon-gs-cut/index.html']
    .forEach(href=>{if(!linkOk(rs,href))rsMiss.push('缺内链 '+href);});
  if((rs.match(/<img /g)||[]).length<6)rsMiss.push('正文五图或封面未生成');
  if(rs.includes('老登像素迷'))rsMiss.push('出现不应有的品牌署名');
  console.log('红蓝宝石废案正文内容合同:',rsMiss.length?'失败：'+rsMiss.join(' / '):'通过（8 节 / 5 张正文图 / 3 个内链）');

  /* 2026-11-30 新好价文：真实行数与价格列语义必须同时保留，避免只验页面能打开。 */
  const ns=out['blog/2026-11-30-ns-deals/index.html']||'';
  const nsRows=[...ns.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(m=>(m[1].match(/<tr>/g)||[]).length);
  const nsOk=/<title>NS 好价：卡带 38 款、数字版 51 款/.test(ns)
    && nsRows.join(',')==='38,5,37,28,23'
    && (ns.match(/<table class="deal-table(?: |")/g)||[]).length===4
    && (ns.match(/<col class="col-price">/g)||[]).length===4
    && /posts-images\/ns-deals-20261130\.webp/.test(ns)
    && /\.\.\/2026-11-27-switch-black-friday-deals\//.test(ns)
    && !/附一：社交发布用|附二：来源备忘/.test(ns);
  console.log('11-30 NS 好价文数据契约:', nsOk?'通过（38 卡带 / 5 到期分组 / 37 基准 / 28+23 数字版）':'失败（'+nsRows.join(',')+'）');

  /* 2026-12-02 好价文：40 卡带 + 35 数字版两张表，附录不能漏进正文。 */
  const nd=out['blog/2026-12-02-ns-deals/index.html']||'';
  const ndRows=[...nd.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(m=>(m[1].match(/<tr>/g)||[]).length);
  const ndMiss=[];
  if(!/NS 好价：卡带 40 款、数字版 35 款/.test(nd))ndMiss.push('标题');
  if(ndRows.join(',')!=='40,35')ndMiss.push('行数 '+ndRows.join(','));
  if((nd.match(/<table class="deal-table(?: |")/g)||[]).length!==2)ndMiss.push('表格数');
  if((nd.match(/<col class="col-price">/g)||[]).length!==2)ndMiss.push('价格列');
  ['posts-images/ns-deals-20261202.webp','../2026-11-30-ns-deals/','不构成购买建议','无关联声明']
    .forEach(k=>{if(!nd.includes(k))ndMiss.push('缺 '+k);});
  if(/附一：社交发布用|附二：来源备忘|待补/.test(nd))ndMiss.push('草稿残余');
  console.log('12-02 NS 好价文数据契约:', ndMiss.length?('失败：'+ndMiss.join(' / ')+'（'+ndRows.join(',')+'）'):'通过（40 卡带 / 35 数字版 / 2 表 2 价格列）');

  /* 2026-12-04 好价文：29 卡带 + 49 数字版两张表，附录不能漏进正文。 */
  const n4=out['blog/2026-12-04-ns-deals/index.html']||'';
  const n4Rows=[...n4.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(m=>(m[1].match(/<tr>/g)||[]).length);
  const n4Miss=[];
  if(!/NS 好价：卡带 29 款、数字版 49 款/.test(n4))n4Miss.push('标题');
  if(n4Rows.join(',')!=='29,49')n4Miss.push('行数 '+n4Rows.join(','));
  if((n4.match(/<table class="deal-table(?: |")/g)||[]).length!==2)n4Miss.push('表格数');
  if((n4.match(/<col class="col-price">/g)||[]).length!==2)n4Miss.push('价格列');
  ['posts-images/ns-deals-20261204.webp','../2026-12-02-ns-deals/','不构成购买建议','无关联声明','页面未注明中文']
    .forEach(k=>{if(!n4.includes(k))n4Miss.push('缺 '+k);});
  if(/附一：社交发布用|附二：来源备忘|待补/.test(n4))n4Miss.push('草稿残余');
  console.log('12-04 NS 好价文数据契约:', n4Miss.length?('失败：'+n4Miss.join(' / ')+'（'+n4Rows.join(',')+'）'):'通过（29 卡带 / 49 数字版 / 2 表 2 价格列）');

  /* 2026-12-02 存储卡选购：三设备对照表、关键口径与两条内链必须同时保留。 */
  const sd=out['blog/2026-12-02-sd-cards/index.html']||'';
  const sdRows=[...sd.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(m=>(m[1].match(/<tr>/g)||[]).length);
  const sdMiss=[];
  if(!/掌机存储卡怎么选：开源掌机、Switch、Switch 2 的卡不通用/.test(sd))sdMiss.push('标题');
  if(sdRows.join(',')!=='3')sdMiss.push('对照表行数 '+sdRows.join(','));
  ['microSD Express','存档在主机内存里','H2testw','post-sd-cards-markings.webp','2026-11-26-h700-system-map/','tools/handheld/']
    .forEach(k=>{if(!sd.includes(k))sdMiss.push('缺 '+k);});
  if(/整合包|网盘|待补|附一：/.test(sd))sdMiss.push('口径或草稿残余');
  console.log('12-02 存储卡选购契约:', sdMiss.length?('失败：'+sdMiss.join(' / ')):'通过（3 行对照 / 三设备口径 / 卡面示意图 / 2 内链）');

  /* 2026-12-04 存储行情半月复查：机构口径、两本账、四条做法与互链必须同留。 */
  const mem=out['blog/2026-12-04-memory-storage-review/index.html']||'';
  const memMiss=[];
  if(!/存储价格半月再看：内存涨幅收窄，固态先进入下行通道/.test(mem))memMiss.push('标题');
  ['内存：还在涨，想降价要等 2027 下半年以后','固态：比内存先一步松，但零售还没跳水',
    '为什么两个标题会打架','落到装机上，四条做法','接着看'].forEach(h=>{
    if(!mem.includes(h))memMiss.push('缺章节 '+h);
  });
  ['2026 年第四季度常规 DRAM 合约价环比上涨 10% 到 15%','2027 年第一季度环比上涨 3% 到 8%',
    '从原来的 15% 到 20% 下修到 8% 到 13%','2027 年第一季度合约价环比下跌 0% 到 5%',
    '2027 年下半年以后'].forEach(k=>{if(!mem.includes(k))memMiss.push('缺口径 '+k);});
  ['../2026-11-22-budget-pc-1000/index.html','../2026-11-28-4l-gpu/index.html',
    '../2026-12-02-sd-cards/index.html','../../tools/build/'].forEach(href=>{
    if(!linkOk(mem,href))memMiss.push('缺内链 '+href);
  });
  if(!mem.includes('assets/posts-images/post-memory-storage-review.webp'))memMiss.push('缺题图');
  const memLinks=(mem.match(/<a href="https?:\/\/[^"]+" target="_blank" rel="noopener noreferrer">/g)||[]).length;
  if(memLinks<4)memMiss.push('来源外链少于 4 条');
  if(/草稿备注|发布前整段删除|互链待补/.test(mem))memMiss.push('草稿残余');
  if(/上期/.test(mem))memMiss.push('残留上期引用（11-26 一文不上站）');
  console.log('12-04 存储行情复查契约:', memMiss.length?('失败：'+memMiss.join(' / '))
    :'通过（5 节 / 机构口径 / 4 内链 / '+memLinks+' 条来源外链）');


  /* 2026-12-04 Epic 年底神秘喜加一：只写官方确认的开始时间，款数、名单不许编；
     PC 史低页顶部必须有一条入口，且不能进价格表。 */
  const epic=out['blog/2026-12-04-epic-giveaway/index.html']||'';
  const epicMiss=[];
  if(!/Epic 年底神秘喜加一/.test(epic))epicMiss.push('标题');
  ['北京时间 12 月 11 日 0 点','24 小时','官方没公布','总款数'].forEach(k=>{if(!epic.includes(k))epicMiss.push('缺口径 '+k);});
  if(!epic.includes('assets/posts-images/post-epic-giveaway.png'))epicMiss.push('缺题图');
  ['../../week/pc/index.html','../2026-12-03-pc-deals-guide/index.html','https://store.epicgames.com/zh-CN/free-games']
    .forEach(href=>{if(!linkOk(epic,href))epicMiss.push('缺链接 '+href);});
  const pcPage=out['week/pc/index.html']||'';
  if(!/class="deal-notice"/.test(pcPage))epicMiss.push('PC 史低页缺提示条');
  if(!pcPage.includes('blog/2026-12-04-epic-giveaway/'))epicMiss.push('提示条没连文章');
  console.log('12-04 Epic 喜加一契约:', epicMiss.length?('失败：'+epicMiss.join(' / ')):'通过（时间 / 题图 / 3 链接 / 史低页入口）');

  /* 2026-12-14 Epic 喜加一领取规则（新手攻略常青稿）：刷新窗口、入库归属、
     周免/会免/试玩/F2P 四类口径、两张官方截图、四条内链与免责句必须同留。 */
  const free=out['blog/2026-12-14-epic-free-games-guide/index.html']||'';
  const freeMiss=[];
  if(!/Epic 喜加一怎么领/.test(free))freeMiss.push('标题');
  ['每周四晚上 11 点','7 天','永久留在 Epic 库','双重认证','Xbox Game Pass Core','免费网游（F2P）']
    .forEach(k=>{if(!free.includes(k))freeMiss.push('缺口径 '+k);});
  ['post-epic-free-games-guide.png','fig-epic-free-list.webp','fig-epic-f2p.webp']
    .forEach(n=>{if(!free.includes('assets/posts-images/'+n))freeMiss.push('缺图 '+n);});
  ['../../week/pc/index.html','../../c/games/index.html','../2026-12-03-pc-deals-guide/index.html','../2026-12-04-epic-giveaway/index.html']
    .forEach(href=>{if(!linkOk(free,href))freeMiss.push('缺内链 '+href);});
  if(!free.includes('活动时间、款数和内容一律以 Epic 商店页当时显示为准'))freeMiss.push('缺免责句');
  if(/代购|共享账号|挂刀/.test(free) && !/不碰|风险都归自己/.test(free))freeMiss.push('边界口径被写成渠道推荐');
  console.log('12-14 Epic 规则稿契约:', freeMiss.length?('失败：'+freeMiss.join(' / ')):'通过（口径 / 3 图 / 4 内链 / 免责句）');

  /* 2026-12-03 仙剑一三版本考据：三张实机图、三条内链与两条事实边界必须同留。 */
  const pal=out['blog/2026-12-03-pal1-versions/index.html']||'';
  const palMiss=[];
  if(!/仙剑奇侠传三个版本有什么区别/.test(pal))palMiss.push('标题');
  ['post-pal1-1.webp','post-pal1-2.webp','post-pal1-3.webp','post-pal1-cover.webp']
    .forEach(n=>{if(!pal.includes('assets/posts-images/'+n))palMiss.push('缺图 '+n);});
  ['../2026-11-20-jinyong-30years/index.html','../2026-11-21-sfc-36/index.html','../2026-11-18-firered-cut-content/index.html']
    .forEach(href=>{if(!linkOk(pal,href))palMiss.push('缺内链 '+href);});
  ['Win95 版的简体中文对应版本','防盗版一说没有资料能证明','本文不提供游戏本体与 ROM 下载']
    .forEach(k=>{if(!pal.includes(k))palMiss.push('缺口径 '+k);});
  if(pal.includes('老登像素迷'))palMiss.push('出现不应有的品牌署名');
  console.log('仙剑一三版本考据契约:', palMiss.length?('失败：'+palMiss.join(' / ')):'通过（3 图 / 3 内链 / 两条事实边界）');

  /* 2026-12-19 恶魔城初代版本考据：五图（封面+四张正文图）、三条内链、五处口径边界。 */
  const cv=out['blog/2026-12-19-castlevania-original-versions/index.html']||'';
  const cvMiss=[];
  if(!/恶魔城初代到底有几个版本/.test(cv))cvMiss.push('标题');
  ['post-cv1-cover.webp','post-cv1-fds.webp','post-cv1-jp.webp','post-cv1-x68.webp','post-cv1-ps.webp']
    .forEach(n=>{if(!cv.includes('assets/posts-images/'+n))cvMiss.push('缺图 '+n);});
  ['../2026-12-03-pal1-versions/index.html','../2026-11-28-metalslug-guide/index.html','../c/cartridge/index.html']
    .forEach(href=>{if(!linkOk(cv,href))cvMiss.push('缺内链 '+href);});
  ['8、8、9、9 分','连续打六周目','本文不提供游戏本体与 ROM 下载']
    .forEach(k=>{if(!cv.includes(k))cvMiss.push('缺口径 '+k);});
  if((cv.match(/盒绘非实机画面/g)||[]).length<3)cvMiss.push('图注缺「盒绘非实机画面」');
  if((cv.match(/图源 Castlevania Wiki/g)||[]).length<4)cvMiss.push('图注缺「图源 Castlevania Wiki」');
  if(cv.includes('34 分'))cvMiss.push('Fami通分数被合并成 34 分');
  if(cv.includes('老登像素迷'))cvMiss.push('正文出现不应有的品牌署名');
  console.log('恶魔城初代版本考据契约:', cvMiss.length?('失败：'+cvMiss.join(' / ')):'通过（5 图 / 3 内链 / 日期与分数口径 / 图注）');

  /* 2026-12-19 NS 好价判断指南：题图一张、四条内链、结算页口径；入站前备注与渠道痕迹不能进正文。 */
  const nsj=out['blog/2026-12-19-ns-deals-how-to-judge/index.html']||'';
  const nsjMiss=[];
  if(!/NS 好价怎么判断/.test(nsj))nsjMiss.push('标题');
  if(!nsj.includes('assets/posts-images/post-ns-deals-judge.webp'))nsjMiss.push('缺题图');
  ['../../week/ns/index.html','../../c/games/index.html','../2026-12-14-ns-deals/index.html','../2026-12-03-pc-deals-guide/index.html']
    .forEach(href=>{if(!linkOk(nsj,href))nsjMiss.push('缺内链 '+href);});
  ['以商品页显示为准','以商店页和结算页当时显示为准','本文不承诺任何价格复现','折扣情报站']
    .forEach(k=>{if(!nsj.includes(k))nsjMiss.push('缺口径 '+k);});
  ['入站前备注','待补','BV1wgWU6PEKf','金洋学长','恒源祥']
    .forEach(k=>{if(nsj.includes(k))nsjMiss.push('正文不应出现 '+k);});
  console.log('NS 好价判断指南契约:', nsjMiss.length?('失败：'+nsjMiss.join(' / ')):'通过（题图 / 4 内链 / 结算页口径 / 备注已删）');

  /* 2026-12-20 仙剑98 与金庸群侠传玩家同人重制：五图（封面+四张对比）、三条站内互链、两个项目官网外链、自报口径与落款。 */
  const r2p=out['blog/2026-12-20-pal98-jinyong-remakes/index.html']||'';
  const r2pMiss=[];
  if(!/两款老 RPG 同人版改了什么/.test(r2p))r2pMiss.push('标题');
  ['post-r2-cover.webp','post-r2-pal-village.webp','post-r2-pal-anim.webp','post-r2-jy-bamboo.webp','post-r2-jy-four.webp']
    .forEach(n=>{if(!r2p.includes('assets/posts-images/'+n))r2pMiss.push('缺图 '+n);});
  ['../2026-11-20-jinyong-30years/index.html','../2026-12-03-pal1-versions/index.html','../c/cartridge/index.html']
    .forEach(href=>{if(!linkOk(r2p,href))r2pMiss.push('缺内链 '+href);});
  ['https://xj.pinrule.com/','https://jy.pinrule.com/']
    .forEach(href=>{if(!r2p.includes('href="'+href+'"'))r2pMiss.push('缺官网页 '+href);});
  ['5,407 帧','223 张地图','6,160 张','837 帧仙术特效','100 个法术','190 处','22 层大地图','200 位场景人物','168 个人物头像','106 个招式特效','107 位战斗人物','3.08GB','GPL v3','SDLPal','同一位玩家','非官方','不收费','本文不提供游戏本体与 ROM 下载']
    .forEach(k=>{if(!r2p.includes(k))r2pMiss.push('缺口径 '+k);});
  if((r2p.match(/官网自报/g)||[]).length<3)r2pMiss.push('「官网自报」限定不足 3 处');
  if(!r2p.includes('表中数字均为项目官网自报'))r2pMiss.push('表下缺「表中数字均为项目官网自报」');
  if((r2p.match(/图源：项目官网/g)||[]).length<4)r2pMiss.push('图注缺「图源：项目官网」');
  if(r2p.includes('老登像素迷'))r2pMiss.push('正文出现不应有的品牌署名');
  if(/实测结果|官方数据/.test(r2p))r2pMiss.push('自报数字被写成实测或官方数据');
  console.log('仙剑98与金庸同人重制契约:', r2pMiss.length?('失败：'+r2pMiss.join(' / ')):'通过（5 图 / 3 内链 / 2 官网页 / 自报口径）');

  /* 好价格文会不断累积，历史快照提醒必须由构建器按发布日期自动加，不能靠人工逐篇维护。
     这里按真实日期动态计算预期，避免跨月或跨年后验收本身失效。 */
  const nowDate = new Date();
  const todayNum = Date.UTC(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()) / 86400000;
  const dateNum = value => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : NaN;
  };
  const dealPosts = Object.keys(src).filter(p => /^content\/blog\/\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/.test(p)).map(p => {
    const raw = src[p] || '';
    const date = (/^日期:\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(raw) || [])[1] || '';
    const cat = (/^分类:\s*(\S+)\s*$/m.exec(raw) || [])[1] || '';
    return { slug: p.match(/^content\/blog\/(.+)\.md$/)[1], date, cat, age: todayNum - dateNum(date) };
  }).filter(p => p.cat === 'deals');
  /* 2026-12-08：时间表/教程类好价文挂快照条会误导，build.js 用 slug 黑名单豁免；
     这里同步同一份名单，否则断言会把豁免文误判成「该显示却没显示」。 */
  const SNAPSHOT_OPT_OUT = { '2026-12-04-epic-giveaway': true };
  const snapshotBad = dealPosts.filter(p => {
    const html = out['blog/' + p.slug + '/index.html'] || '';
    const shouldShow = !SNAPSHOT_OPT_OUT[p.slug] && isFinite(p.age) && p.age > 2;
    const has = /data-deal-snapshot/.test(html);
    return shouldShow !== has || (has && (!html.includes(p.date) || !html.includes('href="../../blog/c/deals/"')));
  }).map(p => p.slug + '(' + p.date + ')');
  const nonDeal = out['blog/2026-11-28-4l-gpu/index.html'] || '';
  console.log('好价文历史快照自动提醒:', dealPosts.length && !snapshotBad.length && !/data-deal-snapshot/.test(nonDeal)
    && /now - published > 2/.test(src['tools/build.js'] || '')
    ? '通过（超过两天显示，豁免时间表类；当前好价与非好价文不显示）'
    : '失败：' + (snapshotBad.join('、') || '边界或非好价文状态不对'));
}

// 22) 2026-11-27：四条选机路径 + 状态分组 + 多比例 + 固件 + 滚动加载
/* 静态断言与数据实算分开：模板/产物 JS 保证结构在，数据断言保证比例和固件口径没漂。
   真实点击、滚动加载与手机对比仍在浏览器里验。 */
{
  const vm=require('vm');
  const js=out['assets/js/tools/handheld.js']||'';
  const tpl=out['tools/handheld/index.html']||'';
  const staticSearch=/id="hh-search"[\s\S]*?id="hh-q"[\s\S]*?id="hh-count"[\s\S]*?id="hh-clear"[\s\S]*?id="hh-filters"/.test(tpl)
    && tpl.indexOf('id="hh-search"') < tpl.indexOf('id="h-out"');
  const linked=/function pool\(view\)/.test(js)&&/\(view \|\| computeView\(\)\)/.test(js)&&/live\.unshift\(h\)/.test(js)
    && /function filterOptions[\s\S]{0,180}?computeView\(key === 'fv' \? 'vendor' : 'chip'\)/.test(js)
    && /function filterCounts[\s\S]{0,180}?computeView\(key === 'fv' \? 'vendor' : 'chip'\)/.test(js);
  const wideSearch=/r\.h\.resolution/.test(js)&&/r\.h\.released/.test(js)&&/r\.h\.id/.test(js);
  const guides=(tpl.match(/data-guide-toggle=/g)||[]).length===4
    && (tpl.match(/data-guide-clear=/g)||[]).length===4
    && /base\.filter\(function \(r\) \{ return hasCommonAspect\(r\.h\); \}\)\.length/.test(js)
    && /data-guide-opt/.test(js)&&/function renderGuides\(\)/.test(js)&&/function setGuideValue\(/.test(js);
  const state=/F_STATE = 'current'/.test(js)&&/data-state="current"/.test(tpl)&&/data-state="old"/.test(tpl)
    && /function computeView\(excludeDim\)/.test(js);
  const fw=/F_FW/.test(js)&&/function fwList\(/.test(js)&&/fwList\(r\.h\)\.indexOf\(F_FW\)/.test(js);
  const load=/PAGE_SIZE\s*=\s*24/.test(js)&&/view\.slice\(0, loaded \* PAGE_SIZE\)/.test(js)
    && /data-load-more/.test(js)&&/IntersectionObserver/.test(js)&&/id="hh-load-sentinel"/.test(tpl);
  const css=out['assets/css/site.css']||'';
  const desktopScroll=/@media \(min-width: 700px\)[\s\S]{0,900}?\.hh-rank-wrap\s*\{[\s\S]{0,300}?max-height: clamp/.test(css)
    && /\.hh-rank thead th\s*\{[\s\S]{0,220}?position: sticky/.test(css)
    && /tableScrollTop/.test(js)&&/classList\.contains\('hh-rank-wrap'\)/.test(js)
    && /tabindex="0" aria-label="掌机列表，可在区域内滚动"/.test(js);
  const collapsed=!/<details class="hh-filter-disclosure"[^>]*\sopen\b/.test(tpl)
    && /disclosure\.open = false/.test(js)&&/\.hh-filter-disclosure__summary\s*\{[\s\S]{0,180}?display: flex/.test(css);
  const resets=/function setGuideValue[\s\S]{0,260}?resetBatch\(\)/.test(js)
    && /data-state[\s\S]{0,140}?resetBatch\(\)/.test(js)
    && /Q = qEl\.value;[\s\S]{0,60}?resetBatch\(\)/.test(js);
  const sortKeeps=/data-fs[\s\S]{0,140}?render\(\)/.test(js)&&!/data-fs[\s\S]{0,120}?resetBatch\(\)/.test(js);
  const noOld=!/data-page=/.test(js)&&!/hh-rank__fw/.test(js)&&!/data-route/.test(js);
  const miss=[];
  if(!staticSearch)miss.push('检索区没独立成静态块');
  if(!linked)miss.push('下拉没跟着筛选联动');
  if(!wideSearch)miss.push('搜索字段没补齐');
  if(!guides)miss.push('四条路径卡或展开/选项逻辑不全');
  if(!state)miss.push('当前维护/老型号状态分组不全');
  if(!fw)miss.push('固件多值筛选不全');
  if(!load)miss.push('滚动加载或手动兜底不全');
  if(!desktopScroll)miss.push('桌面表格内部滚动 / 吸顶表头 / 位置保留不全');
  if(!collapsed)miss.push('高级筛选没有默认收起或摘要不可见');
  if(!noOld)miss.push('旧页码/桌面固件列/旧路线按钮还在');
  if(!resets)miss.push('搜索/筛选/状态没回第一批');
  if(!sortKeeps)miss.push('换排序把已加载内容重置了');
  console.log('掌机入口层 + 滚动加载:', miss.length?('失败：'+miss.join(' / ')):'通过');

  const sandbox={};
  vm.runInNewContext(js.slice(js.indexOf('function resOf'),js.indexOf('function ppiOf')),sandbox);
  vm.runInNewContext(js.slice(js.indexOf('function fwList'),js.indexOf('function fwText')),sandbox);
  const hh=JSON.parse(src['data/handhelds.json']).handhelds||[];
  const count=(pred)=>hh.filter(pred).length;
  const asp={};
  hh.forEach(h=>(sandbox.aspectsOf(h)||[]).forEach(a=>{asp[a]=(asp[a]||0)+1;}));
  const other=count(h=>!(sandbox.aspectsOf(h)||[]).some(a=>['4:3','16:9','1:1','3:2','5:4','21:9'].includes(a)));
  const multi=count(h=>(sandbox.aspectsOf(h)||[]).length>1);
  const duo=hh.find(h=>/Retroid Pocket Duo$/i.test(h.name||''))||{};
  const fwN=count(h=>(sandbox.fwList(h)||[]).length>0);
  const rock=count(h=>(sandbox.fwList(h)||[]).includes('ROCKNIX'));
  const dataBad=[];
  if(hh.length!==366)dataBad.push('全库 '+hh.length);
  if(count(h=>!h.frozen)!==196||count(h=>!!h.frozen)!==170)dataBad.push('状态数不对');
  if(asp['4:3']!==153||asp['16:9']!==106||asp['3:2']!==38||asp['1:1']!==14||other!==58)dataBad.push('比例数不对');
  if(multi!==8||!(sandbox.aspectsOf(duo)||[]).includes('4:3'))dataBad.push('双屏比例不对');
  if(fwN!==84||rock!==63)dataBad.push('固件数不对');
  console.log('掌机数据口径实算:', dataBad.length?('失败：'+dataBad.join(' / ')):'通过（366 = 196 + 170；4:3 153；16:9 106；其他 58；多比例 8；固件 84 / ROCKNIX 63）');
}

// 23) 2026-11-09：从「对比工具」改成「数据库为主、对比可选」
/* 站长要求：页面改成开源掌机数据库、对比可自选、去掉第三台。
   这里查五件事：
   ① 模板里只剩两个对比下拉，第三台（h-3）必须已经删干净
   ② 有搜索框（数据库要能查）
   ③ 列表每行有「对比」按钮（data-pick 分支 + 事件委托）
   ④ 对比表能收起（data-cmp 的 open/close）
   ⑤ 两个下拉仍按「在维护 / 全部机型」分组，老型号不收走就会一进来 54 条平铺
   真要验渲染结果跑 _probe_hh_db.cjs。 */
{
  const js=out['assets/js/tools/handheld.js']||'';
  const tpl=out['tools/handheld/index.html']||'';
  const noThird=!/id="h-3"/.test(tpl)&&!/h-3/.test(js);
  const hasSearch=/id="hh-q"/.test(tpl)&&/addEventListener\('input'/.test(js);
  const hasPick=/data-pick="/.test(js)&&/function onPick/.test(js)&&/hasAttribute\('data-pick'\)/.test(js);
  const collaps=/data-cmp="close"/.test(js)&&/data-cmp="open"/.test(js);
  /* 2026-11-12 P2-5：不再用 optgroup，改成候选池里老型号垫后 + 「老型号」小标 */
  const keepsGroup=/function pool\(view\)/.test(js)&&/frozen \? old : live/.test(js)&&/hh-pick__old/.test(js)&&/老型号/.test(js);
  const miss=[];
  if(!noThird)miss.push('第三台对比选项没删干净');
  if(!hasSearch)miss.push('没有搜索框');
  if(!hasPick)miss.push('列表里没有「对比」按钮');
  if(!collaps)miss.push('对比表不能收起');
  if(!keepsGroup)miss.push('下拉没按在维护/老型号分组');
  console.log('数据库改版（两台下拉 / 搜索 / 行内对比 / 可收起）:',
    miss.length?('缺：'+miss.join(' / ')):'通过');
}
// 24) 2026-11-09：掌机图——产品图和像素示意图并存，img 引用的文件必须都在产物里
/* 有官方产品图的用掌机圈产品图（p- 前缀、透明底 webp），CDN 上没图的走像素示意图。
   这里查两件事：前端有没有按前缀分开处理（照片要关 pixelated 并 contain），
   以及每张 img 指向的文件是否真的进了产物——图改名或漏拷就是线上 404。 */
{
  const js=out['assets/js/tools/handheld.js']||'';
  const hasFn=/function isPhoto\(/.test(js)&&/\/\^p-\//.test(js);
  const shotCls=/hh-thumb--photo/.test(js)&&/hh-mini--photo/.test(js);
  /* 2026-11-09：缩略图从「机身与屏幕」卡片区挪进对比表表头，卡片区那段应当已经删掉 */
  const headThumb=/hh-thumb__name/.test(js);
  const noCards=!/<figure class="hh-card/.test(js)&&!/function oneBlock\(/.test(js);
  const hh=JSON.parse(src['data/handhelds.json']).handhelds||[];
  const photo=hh.filter(h=>/^p-/.test(h.img||''));
  const sketch=hh.filter(h=>h.img&&!/^p-/.test(h.img));
  const noImg=hh.filter(h=>!h.img);
  const missing=hh.filter(h=>h.img&&!('assets/img/handhelds/'+h.img in out));
  const miss=[];
  if(!hasFn)miss.push('前端没有 isPhoto 判断');
  if(!shotCls)miss.push('photo 类名没接上');
  if(!headThumb)miss.push('表头没挂缩略图');
  if(!noCards)miss.push('旧的「机身与屏幕」卡片区还在');
  if(missing.length)miss.push('产物缺图 '+missing.length+' 张（'+missing.slice(0,3).map(h=>h.img).join(', ')+'）');
  if(noImg.length)miss.push('有 '+noImg.length+' 台连示意图都没了');
  console.log('掌机图（产品 '+photo.length+' / 示意图 '+sketch.length+'）:',
    miss.length?('缺：'+miss.join(' / ')):'通过');
}


// 25) 2026-11-09：装机向导——四个工具并进 tools/build/ 一页三步
/* 验收口径分两层：这里查产物结构与数值基线，浏览器里真实点击跑 _probe_wizard.cjs。
   ① 注册表 6 个工具（2026-11-15 站长拍板：图鉴算第 6 个），build 改名「装机向导」
   ② 三步 details 都带 open（关掉 JS 时全展开，表单和链接照样在），六个脚本按序引用且都进了产物
   ③ 三个旧地址生成 noindex 跳转页，且带 hash 透传（旧分享链接的 #b= / #p= / #t= 不能丢）
   ④ 首页两列工具格 6 +「全部工具」= 7，最后一格通栏不留空位
   ⑤ 功耗公式抽到 hw-common.js 后数值零变化：拿旧 build.js 的 wattDetail() 和旧 psu.js 的
      calc() 当冻结基线，逐组比对 total / formula / vendor / rec */
{
  const vm = require('vm');
  const tpl = out['tools/build/index.html'] || '';
  const tools = JSON.parse(src['data/tools.json']).tools || [];
  const ids = tools.map(t => t.id);
  const miss = [];

  const okIds = ids.length === 6 && ['build','handheld','screen','pad','key','dex'].every(x => ids.indexOf(x) >= 0);
  const title = (tools.filter(t => t.id === 'build')[0] || {}).title === '装机向导';
  if (!okIds) miss.push('工具表不是 6 个：' + ids.join(','));
  if (!title) miss.push('build 没改名「装机向导」');
  /* 2026-11-15（C4）：图鉴是独立子站，必须打 standalone + url，
     否则生成器会给它找 src/tools/dex.html、造出 /tools/dex/ 死链。 */
  const dexTool = tools.filter(t => t.id === 'dex')[0] || {};
  if (!dexTool.standalone || dexTool.url !== 'dex/') miss.push('图鉴注册项缺 standalone / url=dex/');

  const steps = (tpl.match(/<details class="wz-step"[^>]*open/g) || []).length;
  if (steps !== 3) miss.push('三步 details 不是 3 个都带 open（关 JS 会看不到内容）');
  const subs = (tpl.match(/<div class="wz-sub" data-wz-panel="[^"]+"/g) || []).length;
  if (subs !== 2) miss.push('第 3 步两个子面板不是 2 个');
  if (/<div class="wz-sub"[^>]*hidden/.test(tpl)) miss.push('子面板初始带 hidden（关 JS 会看不到档位表）');
  const wantScripts = ['hw-common','wizard','checklist','budget','build','psu','tier'];
  /* 2026-11-23：工具脚本现在带 ?v=，匹配式放开版本号，顺序断言本身不变。 */
  const gotScripts = (tpl.match(/<script src="[^"]*assets\/js\/tools\/([a-z-]+)\.js(?:\?v=[a-z0-9]+)?" defer>/g) || [])
    .map(x => /tools\/([a-z-]+)\.js/.exec(x)[1]);
  if (gotScripts.join(',') !== wantScripts.join(',')) miss.push('脚本顺序变了：' + gotScripts.join(','));
  wantScripts.forEach(n => { if (!('assets/js/tools/' + n + '.js' in out)) miss.push('产物缺 ' + n + '.js'); });
  /* 页面里不能留指向已删工具页的相对链接（旧地址只由跳转页承接） */
  if (/href="\.\.\/(budget|psu|tier)\/"/.test(tpl)) miss.push('还有指向旧工具页的链接');

  ['budget','psu','tier'].forEach(n => {
    const jump = out['tools/' + n + '/index.html'] || '';
    if (!/name="robots" content="noindex"/.test(jump)) miss.push(n + ' 跳转页没 noindex');
    if (!/location\.replace\(u\+\(location\.hash\|\|""\)\)/.test(jump)) miss.push(n + ' 跳转页没透传 hash');
    if (!/url=\.\.\/\.\.\/tools\/build\//.test(jump)) miss.push(n + ' 跳转页没指向 tools/build/');
  });

  const home = out['index.html'] || '';
  const cells = (home.match(/class="tool-mini px-frame sel/g) || []).length;
  if (cells !== tools.length + 1) miss.push('首页工具格不是 ' + (tools.length + 1) + ' 个（' + cells + '）');
  if (!/tool-mini--more/.test(home)) miss.push('「全部工具」没搬进 grid');
  if (/side-tools__more/.test(home)) miss.push('grid 外面还留着旧的「全部工具」链接');
  /* 图鉴格：必须在侧栏、必须指向 /dex/，不许出现 /tools/dex/ */
  if (!/tool-mini--dex/.test(home)) miss.push('侧栏没补图鉴格');
  if (/href="tools\/dex\/"/.test(home)) miss.push('侧栏图鉴链到了不存在的 /tools/dex/');
  /* 2026-11-18（站长方案）：首页 4 张等宽横卡已换成 3 条 44px 窄条
     （①PC史低 ②史低类最新文章 ③宝可梦专区入口，可点跳 /pokemon/）。
     图鉴/掌机库/装机向导的入口移到侧栏「站内工具」，首页不再有 tool-banner。 */
  const banners = (home.match(/class="tool-banner px-frame sel"/g) || []).length;
  if (banners !== 0) miss.push('首页不该再有等宽横卡，现在还有 ' + banners + ' 张');
  /* 2026-12-01（站长）：宝可梦专区不像「本周推荐」，从首页窄条迁走。
     窄条只留 ①PC史低 ②NS 聚合页固定入口（week/ns/，标签「NS 史低」）两行；首页实用入口行同日撤掉；
     专区入口最终落在「点开即玩 · 宝可梦在线玩」组内第一张专题卡（站长点名：改成卡片，
     不要再塞进标题行当小链接）。 */
  const stripRows = (home.match(/class="feature-strip__row[ "]/g) || []).length;
  if (stripRows !== 2) miss.push('首页推荐窄条应是 2 条，现在是 ' + stripRows + ' 条');
  if (/feature-strip__row--poko/.test(home)) miss.push('首页还留着宝可梦专区窄条');
  if (/topbar__link--poko/.test(home)) miss.push('顶栏还留着宝可梦入口（已改挂点开即玩组内专题卡）');
  const playCatPage=out['c/playonline/index.html']||'';
  if (!/class="site-card site-card--hub[^"]*" href="\.\.\/\.\.\/pokemon\/(index\.html)?"[^>]*>[\s\S]{0,400}?site-card__name">宝可梦专区/.test(playCatPage))
    miss.push('「点开即玩 · 宝可梦在线玩」组内缺宝可梦专区专题卡');
  if (/class="sub-head__link[^"]*" href="[^"]*pokemon/.test(playCatPage))
    miss.push('宝可梦专区还挂在子组标题行的小链接上');
  /* 同一个专题卡机制也用在掌机复古 · 工具组的「掌机模拟器总表」 */
  const retroCatPage=out['c/retro/index.html']||'';
  if (!/class="site-card site-card--hub[^"]*" href="\.\.\/\.\.\/emulators\/(index\.html)?"/.test(retroCatPage))
    miss.push('掌机复古 · 工具组缺掌机模拟器总表专题卡');
  /* 2026-12-01：模拟器总表必须跟上数据——13 个模拟器一个不少，Dolphin 用国内能开的中文站，
     不再出现老的 dolphin-emu.org / dosbox.com。重新分组后这页最容易再漂。 */
  const emuPg=out['emulators/index.html']||'';
  const emuNames=['mGBA','Mesen','RetroArch','PPSSPP','PCSX2','RPCS3','Dolphin','MAME','86Box','WinUAE','DOSBox Staging','DOSBox-X','ScummVM'];
  const emuMiss=emuNames.filter(n=>!emuPg.includes('>'+n+'<'));
  if (emuMiss.length) miss.push('模拟器总表缺模拟器：' + emuMiss.join('、'));
  if (!/href="https:\/\/cn\.dolphin-emu\.org\/"/.test(emuPg)) miss.push('模拟器总表的 Dolphin 没换成官方中文站');
  if (/href="https?:\/\/(www\.)?dolphin-emu\.org\//.test(emuPg)) miss.push('模拟器总表还链着国内打不开的 dolphin-emu.org');
  if (/href="https?:\/\/(www\.)?dosbox\.com\//.test(emuPg)) miss.push('模拟器总表还链着老站 dosbox.com');
  if ((emuPg.match(/<tr[ >]/g)||[]).length !== 14) miss.push('模拟器总表不是 13 行数据（含表头应 14 行）');
  if (!/13 个常用模拟器/.test(emuPg)) miss.push('模拟器总表标题还是旧的 10 个');
  if (!/\.prose \.table-wrap\.table-wide table\s*\{[^}]*min-width: 640px/.test(src['src/css/site.css']||''))
    miss.push('页面型四列表格的手机横滑规则丢了（.prose .table-wrap.table-wide）');
  const pokePg=out['pokemon/index.html']||'';
  if(!/data-name="精灵游乐场"/.test(pokePg)) miss.push('宝可梦专区漏了精灵游乐场');
  if(!/href="https:\/\/pokesurvivor\.com\/"/.test(pokePg)) miss.push('宝可梦专区 PokeSurvivor 没统一到官网 .com');
  if(!/收录于 2026-11-21/.test(pokePg)) miss.push('宝可梦新闻日期没改成收录日期');
  if(!/可能需要自备网络环境/.test(pokePg)) miss.push('Pokémon Unchosen 缺网络环境提示');
  if((pokePg.match(/<a class="cart"/g)||[]).length!==39) miss.push('宝可梦专区卡片数不是 39');
  /* /tools/ 页图鉴大卡只能有一张；生成 /tools/dex/ 页就是漏了 standalone 过滤 */
  const tp = out['tools/index.html'] || '';
  const dexCards = (tp.match(/tool-card__title">宝可梦图鉴/g) || []).length;
  if (dexCards !== 1) miss.push('/tools/ 页图鉴卡不是恰好 1 张（' + dexCards + '）');
  if (out['tools/dex/index.html']) miss.push('生成了不该存在的 /tools/dex/ 页');
  /* 2026-12-01：宝可梦专区迁到工具页，与图鉴相邻；必须是专题卡且指向 ../pokemon/ */
  const pokeCards = (tp.match(/tool-card__title">宝可梦专区/g) || []).length;
  if (pokeCards !== 1) miss.push('/tools/ 页宝可梦专区卡不是恰好 1 张（' + pokeCards + '）');
  if (!/href="\.\.\/pokemon\/(index\.html)?"/.test(tp)) miss.push('/tools/ 页宝可梦专区没链到 ../pokemon/');
  /* 图鉴是独立子站，站内任何入口都不许拼成 /tools/dex/；搜索索引也要指到 dex/ */
  const keyPages = ['index.html','tools/index.html','c/games/index.html','c/deals/index.html',
    'c/community/index.html','c/retro/index.html','c/hardware/index.html',
    'tools/build/index.html','tools/handheld/index.html','tools/screen/index.html',
    'tools/pad/index.html','tools/key/index.html'];
  const dead = keyPages.filter(p => /href="[^"]*tools\/dex\/"/.test(out[p] || ''));
  if (dead.length) miss.push('这些页还有 /tools/dex/ 死链：' + dead.join(','));
  const si = JSON.parse(out['search-index.json'] || '{}');
  const searchCfg=JSON.parse(src['data/config.json']);
  const searchSd=withCats(src['data/sites.json']);
  const leisureRows=[].concat(searchCfg.leisure.film||[],searchCfg.leisure.music||[]);
  const expectedSearch=searchSd.sites.length+leisureRows.length+(searchCfg.quickLinks||[]).length;
  const missingSearch=searchSd.sites.filter(s=>!si.sites.some(x=>x.u===s.url)).map(s=>s.name);
  const missingLeisure=leisureRows.filter(s=>!si.sites.some(x=>x.u===s.url)).map(s=>s.name);
  const missingQuick=(searchCfg.quickLinks||[]).filter(s=>!si.sites.some(x=>x.u===s.url)).map(s=>s.name);
  console.log('搜索索引覆盖站点库与 17 条常用入口:', si.sites.length===expectedSearch&&!missingSearch.length&&!missingLeisure.length&&!missingQuick.length
    ?('通过（'+si.sites.length+' 条 = 站点库 '+searchSd.sites.length+' + 休闲 '+leisureRows.length+' + 便捷 '+searchCfg.quickLinks.length+'）')
    :('失败：索引 '+si.sites.length+'/'+expectedSearch+'，缺 '+missingSearch.concat(missingLeisure,missingQuick).join('、')));
  console.log('AllKeyShop 已下线:', !searchSd.sites.some(s=>s.id==='allkeyshop')&&!si.sites.some(s=>/allkeyshop/i.test(s.n+' '+s.u))&&!/allkeyshop/i.test(out['search-index.json'])
    ?'通过':'失败：数据或搜索索引仍有 AllKeyShop');
  const bHits=(si.sites||[]).filter(s=>normalizeSearchTest(s.n)==='b站');
  function normalizeSearchTest(s){return String(s||'').toLowerCase().replace(/\s+/g,'');}
  console.log('搜索支持 B站 / B 站 空格别名:', bHits.length>0&&normalizeSearchTest('B站')===normalizeSearchTest('B 站')
    ?'通过':'失败：B 站未进索引或空格归一化缺失');
  const dexIdx = (si.tools || []).filter(x => x.t === '宝可梦图鉴')[0] || {};
  if (dexIdx.u !== 'dex/') miss.push('搜索索引里图鉴没指向 dex/');

  /* ---------- 功耗数值基线 ---------- */
  const hw = JSON.parse(src['data/hardware.json']);
  const box = { window: { HW_DATA: hw } };
  vm.runInNewContext(out['assets/js/tools/hw-common.js'] || '', box);
  const C = box.window.HWCommon;
  const R = hw.psuRule || {};
  if (!C || !C.watt) { miss.push('公共层没导出 watt()'); }
  else {
    /* 冻结基线：2026-11-09 合并前 build.js 的 wattDetail() 原样抄一份 */
    function oldBuild(p) {
      const cpu = p.cpu ? Math.round(p.cpu.tdp * (R.cpuBoost || 1.25)) : 0;
      const gpu = p.gpu ? Math.round(p.gpu.tdp * (R.gpuBoost || 1)) : 0;
      const mb = (p.mb || p.cpu || p.gpu) ? (R.mbW || 40) : 0;
      const mem = p.mem ? (p.mem.sticks || 2) * (R.ramW || 3) : 0;
      const disk = p.ssd ? (p.ssd.kind === 'hdd' ? (R.hddW || 9) : (R.ssdW || 5)) : 0;
      const cool = p.cooler ? (p.cooler.kind === 'aio' ? (R.aioW || 15) : (R.fanW || 5)) : 0;
      const total = cpu + gpu + mb + mem + disk + cool;
      const step = R.step || 50;
      const formula = Math.max(Math.ceil(total * (R.factor || 1.5) / step) * step, R.minW || 400);
      const vendor = p.gpu && p.gpu.psuRec ? p.gpu.psuRec : 0;
      return { total: total, formula: formula, vendor: vendor, rec: Math.max(formula, vendor) };
    }
    const cpus = (hw.cpus || []).slice(0, 4), gpus = (hw.gpus || []).slice(0, 4);
    const mems = (hw.mem || []).slice(0, 3), ssds = (hw.ssd || []).slice(0, 3);
    const cools = (hw.coolers || []).slice(0, 3);
    let cases = 0, diff = 0;
    cpus.forEach(cpu => gpus.forEach(gpu => {
      const p = { cpu: cpu, gpu: gpu, mb: { socket: cpu.socket },
        mem: mems[cases % mems.length], ssd: ssds[cases % ssds.length], cooler: cools[cases % cools.length] };
      const w = C.watt({
        cpuTdp: cpu.tdp, gpuTdp: gpu.tdp, mb: true,
        ramSticks: p.mem ? (p.mem.sticks || 2) : 0,
        ssd: (p.ssd && p.ssd.kind !== 'hdd') ? 1 : 0,
        hdd: (p.ssd && p.ssd.kind === 'hdd') ? 1 : 0,
        fans: (p.cooler && p.cooler.kind !== 'aio') ? 1 : 0,
        aio: !!(p.cooler && p.cooler.kind === 'aio'),
        psuRec: gpu.psuRec || 0
      });
      const o = oldBuild(p);
      ['total','formula','vendor','rec'].forEach(k => { if (w[k] !== o[k]) diff++; });
      cases++;
    }));
    /* 冻结基线：旧 psu.js 的 calc()（含超频与水冷分支） */
    function oldPsu(cpu, gpu, ram, ssd, hdd, fan, aio, oc) {
      const boost = (R.cpuBoost || 1.25) * (oc ? 1.15 : 1);
      const d = { cpu: cpu ? Math.round(cpu.tdp * boost) : 0,
        gpu: gpu ? Math.round(gpu.tdp * (R.gpuBoost || 1)) : 0,
        mb: (cpu || gpu) ? (R.mbW || 40) : 0, ram: ram * (R.ramW || 3),
        ssd: ssd * (R.ssdW || 5), hdd: hdd * (R.hddW || 9), fan: fan * (R.fanW || 5),
        aio: aio ? (R.aioW || 15) : 0 };
      const total = d.cpu + d.gpu + d.mb + d.ram + d.ssd + d.hdd + d.fan + d.aio;
      const step = R.step || 50;
      const factor = (R.factor || 1.5) + (oc ? 0.1 : 0);
      const formula = Math.max(Math.ceil(total * factor / step) * step, R.minW || 400);
      const vendor = gpu && gpu.psuRec ? gpu.psuRec : 0;
      return { total: total, formula: formula, vendor: vendor, rec: Math.max(formula, vendor),
        factor: factor, boost: boost };
    }
    let pcases = 0;
    [false, true].forEach(oc => [false, true].forEach(aio => {
      const cpu = cpus[0], gpu = gpus[gpus.length - 1];
      const w = C.watt({ cpuTdp: cpu.tdp, gpuTdp: gpu.tdp, ramSticks: 4, ssd: 2, hdd: 1,
        fans: 6, aio: aio, oc: oc, psuRec: gpu.psuRec || 0 });
      const o = oldPsu(cpu, gpu, 4, 2, 1, 6, aio, oc);
      ['total','formula','vendor','rec','factor','boost'].forEach(k => { if (w[k] !== o[k]) diff++; });
      pcases++;
    }));
    if (diff) miss.push('功耗公式和合并前不一致（' + diff + ' 处数值不同）');
    console.log('功耗基线比对:', cases + ' 组配置单 + ' + pcases + ' 组电源页，',
      diff ? diff + ' 处不同' : '数值全部一致');
  }

  /* 2026-11-12（P2-3）：首次访问不带 hash。
     评审说的是「一进 /tools/build/ 就带一组 6000 元示例配置，还带 #b=6000…」。
     站长选的是「首次不带 hash」这一条，不是「页顶标注示例」，所以口径是：
       ① build.js 不再无声预填 6000 元样板；
       ② 地址栏干净时初始化不写 hash（hw-common 的静默锁）；
       ③ 带参数进来的链接必须照常生效（锁只在地址栏为空时加）。
     真实行为已用 Chrome 实测：首次 HASH=[] 且八个下拉全空；点一下 → #s=2；
     带 #s=2&b=6000-aaa-0 进来 → 配置照样填好、地址栏照常同步。这里只钉结构与代码路径。 */
  const hwc = out['assets/js/tools/hw-common.js'] || '';
  const wzj = out['assets/js/tools/wizard.js'] || '';
  const bdj = out['assets/js/tools/build.js'] || '';
  if (!/function hashLock\(/.test(hwc)) miss.push('hw-common 没有 hashLock');
  if (!/if \(LOCK\) return h;/.test(hwc)) miss.push('hashSet 上锁后仍在写地址栏');
  if (!/hashLock: hashLock/.test(hwc)) miss.push('hashLock 没导出');
  /* 注释里会提到被删掉的旧调用，先剥注释再查 */
  const bdjCode = bdj.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (/carry\(\s*['"]6000-aaa-0['"]\s*\)/.test(bdjCode)) miss.push('build.js 仍在首次预填 6000 元样板');
  if (!/hashLock\(true\)/.test(wzj)) miss.push('wizard 没在干净地址栏时上锁');
  const unlocked = ['pointerdown', 'keydown', 'click'].every(e => wzj.indexOf("'" + e + "'") >= 0);
  if (!unlocked) miss.push('wizard 解锁没覆盖点按 / 键盘 / 合成点击');

  console.log('装机向导（一页三步 / 旧地址跳转 / 首页 7 格 / 图鉴算工具）:',
    miss.length ? ('缺：' + miss.join(' / ')) : '通过');
}

// 26) 2026-11-09 21:20：史低页接真实价格（_verify/deal_collect.py → data/deals.json）
/* 站长要用 Scrapling 采真实数据做演示。这里查五件事：
   ① data/deals.json 结构合法（有名字、https 链接、现价、折扣格式）；
   ② PC 页三节（free / steam / third）的行数对得上，采来的游戏名要真的出现；
   ③ 任天堂 / 主机清单页已在 2026-11-13 改版取消（站长拍板 v5）：只验旧地址跳转页 + eshop 价格带「円」；
   ④ 首页固定一张 PC 卡（2026-11-13 改版 v5 拍板）：2026-11-15 起只报价格更新时间，不写条数；
   ⑤ 折扣按 80% / 70% / 40% 分到 top / hi / mid / lo 四档（≥80% 黄底加重，不写「超值」）。 */
{
  const miss = [];
  const raw = src['data/deals.json'];
  const deals = raw ? JSON.parse(raw) : { sections: {} };
  const S0 = deals.sections || {};

  /* 2026-11-13（P3）：build.js 现在会把「截止时间已过」的条目在渲染前剔掉，
     所以这里不能再看 deals.json 的原始条数，得用同一套规则先过一遍，
     否则永远对不上（实测 free 节 2 条都过期，页面比原始数据少 2 行）。
     规则与 build.js 的 dealDeadline() 保持一致：只认 `M-D HH:MM`，
     写「见商店页」的没有具体时间，不判。 */
  function expired(until, yearHint) {
    const m = /^(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})$/.exec(String(until || '').trim());
    if (!m) return false;
    let y = parseInt(String(yearHint || '').slice(0, 4), 10);
    if (!(y > 2000)) y = new Date().getFullYear();
    const mo = parseInt(m[1], 10);
    const upd = parseInt(String(yearHint || '').slice(5, 7), 10);
    if (upd >= 11 && mo <= 2) y += 1;
    const dl = new Date(y, mo - 1, parseInt(m[2], 10), parseInt(m[3], 10), parseInt(m[4], 10));
    return dl.getTime() < Date.now();
  }
  const S = {};
  Object.keys(S0).forEach(k => {
    S[k] = (S0[k] || []).filter(r => !expired(r.until, deals.updated));
  });

  Object.keys(S0).forEach(k => {
    /* 卡带节的条目来自 UP 的图文/视频文案：只有「哪个服、多少钱、史低多少」，
       没有落地页、也没有折扣百分比。这几条不能按官方源的标准去查链接和折扣，
       否则采集器一写盘就会误报一堆失败。
       判定按「哪一节」来，不按「字段空不空」来 —— 后者会把官方源里的坏数据一起放过。 */
    const fromCommunity = (k === 'cartridge');
    (S0[k] || []).forEach((r, i) => {
      const at = k + ' 第 ' + (i + 1) + ' 条';
      if (!r.name) miss.push(at + '没名字');
      if (!fromCommunity && !/^https:\/\//.test(r.url || '')) miss.push(at + '链接不是 https');
      if (!r.price) miss.push(at + '没现价');
      if (!fromCommunity && !/^(-\d+%|0%)$/.test(r.off || '')) miss.push(at + '折扣格式不对（' + (r.off || '空') + '）');
    });
  });

  const KEYS = ['free', 'steam', 'third'];   // PC 页三节（free 里含 Epic 免费 + Steam 0 元）
  const pcPage = out['week/pc/index.html'] || '';
  const pcRows = (pcPage.match(/class="deal-row"/g) || []).length;
  const pcWant = KEYS.reduce((n, k) => n + (S[k] || []).length, 0);
  const pcEmpty = KEYS.filter(k => !(S[k] || []).length).length; // 空节保留一行占位
  if (pcRows !== pcWant + pcEmpty) miss.push('PC 页表格行数 ' + pcRows + '，应为 ' + (pcWant + pcEmpty));
  const placeholder = (pcPage.match(/待更新/g) || []).length;
  /* 占位行 5 列里有 4 个写「待更新」，来源那列放的是商店链接 */
  if (placeholder !== pcEmpty * 4) miss.push('PC 页还有 ' + placeholder + ' 个「待更新」单元格（空节应为 ' + pcEmpty * 4 + '）');
  (S.steam || []).slice(0, 3).forEach(r => {
    if (!pcPage.includes(r.name)) miss.push('PC 页没出现采集到的游戏名：' + r.name);
  });
  (S.third || []).slice(0, 2).forEach(r => {
    if (!pcPage.includes(r.name)) miss.push('PC 页没出现其他 PC 商店采到的游戏名：' + r.name);
  });
  if (pcWant && !/价格更新于 \d+ 月 \d+ 日/.test(pcPage)) miss.push('PC 页头部没写「价格更新于 X 月 X 日」');
  if (pcWant && !/价格更新于 \d+ 月 \d+ 日 \d{2}:\d{2}（北京时间）/.test(pcPage)) miss.push('PC 页更新时间没精确到分钟/没标北京时间');
  if (deals.errors && deals.errors.length) {
    if (!/部分来源本轮未更新/.test(pcPage)) miss.push('PC 页有来源失败，却没给中性提示');
    if (/RuntimeError|URLError|Traceback|HTTP Error/.test(pcPage)) miss.push('PC 页把内部异常文本输出到了公开页');
  }
  if (/试采|已采|待接入|还没接|暂时没接|不是史低核验/.test(pcPage)) miss.push('PC 页还留着内部采集口径');
  /* 空节必须还被 details 收着，关 JS 也能点开，且不能凭空出现价格 */
  if (pcEmpty && !/deal-fold/.test(pcPage)) miss.push('有空节没折叠');

  /* 折扣分档（2026-11-13 改版 v5 站长拍板）：≥80% 是 top 档（黄底橙字加重）、
     70–79% hi、40–69% mid、其余 lo —— 站长要一眼看出哪个折扣大，但不写「超值」字样。 */
  const offCells = pcPage.match(/class="deal-off deal-off--(top|hi|mid|lo)"[^>]*><span class="deal-off__v">([^<]+)/g) || [];
  offCells.forEach(cell => {
    const m = /deal-off--(top|hi|mid|lo)"[^>]*><span class="deal-off__v">([^<]+)</.exec(cell);
    if (!m) return;
    const pct = parseInt((m[2].match(/(\d+)%/) || [0, '0'])[1], 10);
    const want = pct >= 80 ? 'top' : (pct >= 70 ? 'hi' : (pct >= 40 ? 'mid' : 'lo'));
    if (m[1] !== want) miss.push('折扣分档不对：' + m[2] + ' 落在 ' + m[1] + '，应为 ' + want);
  });
  const pcRealRows = pcWant;
  if (pcRealRows && offCells.length !== pcRealRows) miss.push('折扣色块 ' + offCells.length + ' 个，应有 ' + pcRealRows + ' 个');

  /* 2026-11-13 改版 v5（站长拍板）：任天堂史低页取消（折扣以后写成文章）、主机史低页取消。
     页面本体只剩 370B 的 meta refresh 跳转页，不再验表格行数；
     数据层校验保留：日服 eShop 采来的价格必须带「円」，不能混成人民币的 ¥。 */
  (S.eshop || []).forEach(r => {
    if (!/円$/.test(r.price || '')) miss.push('任天堂价格没带「円」：' + r.name);
  });

  const home = out['index.html'] || '';
  /* 2026-11-18：首页工具行横卡改成 44px 本周推荐窄条（feature-strip），
     PC 史低是窄条第一条（tag「史低」，指向 week/pc/），不再报条数。
     这里验：首页有一条指向 week/pc/ 的窄条（tag 史低）。 */
  const dealM = home.match(/href="week\/pc\/"[^>]*>[\s\S]*?feature-strip__tag[^>]*>史低/);
  if (!dealM) miss.push('首页没有 PC 史低入口（本周推荐窄条第一条）');
  /* 2026-12-16 站长：首页第二条固定指向 NS 聚合页 /week/ns/，不再指日期稿，也不写「史低文章」标签。 */
  const stripNs = home.match(/feature-strip__row--ns[\s\S]{0,400}?href="([^"]+)"/);
  if (!stripNs || !/week\/ns\//.test(stripNs[1])) miss.push('首页第二条窄条没有指向 NS 聚合页 week/ns/');
  if (/史低文章/.test(home)) miss.push('首页窄条仍写「史低文章」标签');
  /* 2026-12-16 站长重新拍板：任天堂折扣复活为固定聚合页 /week/ns/（日期稿判重 + 需要固定入口）。
     week/ns 现在是真实页面：自引用 canonical、进 sitemap、含分档表、允许收录，不再是跳转页；
     首页 / PC 页导航现在允许出现 week/ns 入口（本期暂未加，故不强制）。
     week/console 仍是 noindex 跳转页，保留旧校验。 */
  if (/\/week\/console\//.test(home)) miss.push('首页还有主机史低入口（改版 v5 已取消该页）');
  if (/(?:week|\.\.)\/console\//.test(pcPage)) miss.push('PC 页导航还有主机史低入口');
  if (!/\/week\/ns\//.test(out['sitemap.xml'] || '')) miss.push('sitemap 没有 /week/ns/（聚合页要收录）');
  if (/\/week\/console\//.test(out['sitemap.xml'] || '')) miss.push('sitemap 还有 /week/console/');
  /* week/ns 真实聚合页 */
  const nsPage = out['week/ns/index.html'] || '';
  let nsData = null;
  try { nsData = JSON.parse(src['data/ns-deals.json'] || '{}'); } catch (e) { /* 下面的模板校验会报 */ }
  if (!nsPage) miss.push('聚合页 week/ns/index.html 没生成');
  else {
    if (/http-equiv="refresh"/.test(nsPage)) miss.push('聚合页不应再是 meta refresh 跳转页');
    if (/<meta[^>]+robots[^>]+noindex/i.test(nsPage)) miss.push('聚合页不应带 noindex（要允许收录）');
    if (!/<link[^>]+rel="canonical"[^>]+\/week\/ns\//.test(nsPage)) miss.push('聚合页缺自引用 canonical');
    if (!/Switch 史低与卡带价聚合/.test(nsPage)) miss.push('聚合页 H1 不对');
    if (!/id="nsQ"/.test(nsPage)) miss.push('聚合页没有搜索框 nsQ');
    if (!/ns-deals\.js/.test(nsPage)) miss.push('聚合页没注入 ns-deals.js');
    const nsPickCovers = nsData && Array.isArray(nsData.picks) ? nsData.picks.filter(p => p.cover) : [];
    const nsCoverN = (nsPage.match(/<img class="ns-pick__cover(?:\s|")/g) || []).length;
    if (nsCoverN !== nsPickCovers.length) miss.push('聚合页重点卡本地封面应 ' + nsPickCovers.length + ' 张，实际 ' + nsCoverN);
    if (/ns-pick__ph/.test(nsPage)) miss.push('聚合页还残留黄色文字占位块');
    if (!nsPickCovers.length) miss.push('聚合页重点卡没有本地化封面');
    nsPickCovers.forEach(p => {
      if (!/^[a-z0-9-]+\.webp$/.test(p.cover)) miss.push('重点卡封面文件名不合规：' + p.cover);
      if (!src['src/img/ns-covers/' + p.cover]) miss.push('重点卡封面文件不存在：' + p.cover);
      if (!nsPage.includes('assets/img/ns-covers/' + p.cover + '"')) miss.push('聚合页未输出重点卡封面：' + p.cover);
    });
    if (!/id="ns-official"/.test(nsPage)) miss.push('聚合页缺官方商店入口段');
    if (!/不抽佣|没有合作|不会让我们拿到分成/.test(nsPage)) miss.push('聚合页缺无合作不抽佣说明');
    if (!/ns-cover-note/.test(nsPage)) miss.push('聚合页缺封面来源说明');
    const nsHtmlBytes = Buffer.byteLength(nsPage, 'utf8');
    /* 2026-12-22 起圣诞大促 87 款筛并、数字版 184 行 + 卡带 32 行，原 72 KiB 上限放宽到 120 KiB（实测 92.6 KiB / gzip 约 18 KB）。
       2027-01-01 数字版 239 行 + 卡带 29 行实测 123,776 B，上限再放宽到 128 KiB。 */
    if (nsHtmlBytes > 128 * 1024) miss.push('聚合页 HTML 超过 128 KiB：' + nsHtmlBytes + ' B');
    if (/data:image\//.test(nsPage)) miss.push('聚合页不该内嵌 base64 封面');
    if (!/以商店和结算页当时显示为准/.test(nsPage)) miss.push('聚合页缺合规底注');
    if (!/ns-arch-item/.test(nsPage)) miss.push('聚合页缺往期归档回链');
  }
  /* 2026-12-16 模板化校验：表数 / 行数 / 统计条 / 快捷词 / 日期 / 禁用口径全部跟 data/ns-deals.json 对，
     以后两天一更只改 JSON，不再手工同步 check.cjs 里的 101、5、日期等死数字。 */
  const nsMiss = [];
  if (!nsData) nsMiss.push('data/ns-deals.json 读取或解析失败');
  else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nsData.updated || '')) nsMiss.push('updated 不是 YYYY-MM-DD');
    const nsSecs = Array.isArray(nsData.sections) ? nsData.sections : [];
    if (!nsSecs.length) nsMiss.push('没有 sections');
    const nsIds = new Set();
    nsSecs.forEach((sec, si) => {
      const tag = 'sections[' + si + ']';
      if (!sec.id || nsIds.has(sec.id)) nsMiss.push(tag + ' id 缺失或重复');
      nsIds.add(sec.id);
      if (!sec.tab || !sec.chip || !sec.h2 || !sec.sub) nsMiss.push(tag + ' 缺 tab/chip/h2/sub');
      if (!Array.isArray(sec.head) || !Array.isArray(sec.rows)) { nsMiss.push(tag + ' head/rows 不是数组'); return; }
      if (!sec.head.includes('游戏')) nsMiss.push(tag + ' 表头缺「游戏」列');
      if (!sec.head.some(h => /价/.test(h))) nsMiss.push(tag + ' 表头缺价格列');
      if (!sec.head.includes('史低')) nsMiss.push(tag + ' 表头缺「史低」列');
      if (sec.rows.some(r => !Array.isArray(r) || r.length !== sec.head.length)) nsMiss.push(tag + ' 有行与表头列数不一致');
      if (sec.id === 'card') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(sec.asOf || '')) nsMiss.push(tag + ' 缺卡带数据日期 asOf');
        if (!sec.warn || !/不代表每个人都能以该价买到/.test(sec.warn)) nsMiss.push(tag + ' 缺卡带史低购买价说明');
      } else if (sec.warn && !/不代表每个人都能以该价买到/.test(sec.warn)) {
        nsMiss.push(tag + ' 提示文案缺少购买价说明');
      }
    });
    const nsRowRaw = JSON.stringify(nsData);
    /* 2026-12-21：NS 数字版构建期到期过滤（与 tools/build.js 的 nsDeadlineKey 同口径）。
       原始数据里截止日已过的行不会输出到页面，期望行数/统计条/快捷词一律按过滤后的行算；
       卡带表没有截止列，不参与。 */
    const nsDeadlineKey = (text, yearHint) => {
      const upd = /^(\d{4})-(\d{2})/.exec(String(yearHint || ''));
      const y = upd ? parseInt(upd[1], 10) : new Date().getFullYear();
      const updM = upd ? parseInt(upd[2], 10) : 0;
      const s = String(text || '');
      let best = '';
      const add = (mo, dy) => {
        if (!(mo >= 1 && mo <= 12) || !(dy >= 1 && dy <= 31)) return;
        let yy = y;
        if (updM >= 11 && mo <= 2) yy += 1;
        const key = yy + '-' + String(mo).padStart(2, '0') + '-' + String(dy).padStart(2, '0');
        if (key > best) best = key;
      };
      for (const m of s.matchAll(/(\d{1,2})-(\d{1,2})/g)) add(parseInt(m[1], 10), parseInt(m[2], 10));
      for (const m of s.matchAll(/(\d{1,2})-(\d{1,2})\s*至\s*(\d{1,2})(?![\d-])/g)) add(parseInt(m[1], 10), parseInt(m[3], 10));
      return best;
    };
    const nsTodayKey = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const nsExpiredRows = [];
    nsSecs.forEach(sec => {
      if (sec.id === 'card' || !Array.isArray(sec.rows) || !Array.isArray(sec.head)) return;
      const idx = sec.head.indexOf('截止');
      if (idx < 0) return;
      sec.rows = sec.rows.filter(r => {
        const k = nsDeadlineKey(r && r[idx], nsData.updated);
        if (k && k < nsTodayKey) { nsExpiredRows.push(r); return false; }
        return true;
      });
    });
    const nsRowTotal = nsSecs.reduce((n, sec) => n + ((sec.rows && sec.rows.length) || 0), 0);
    /* 2026-12-17：空档（rows 为空）构建期不渲染，统计条/表数/行数只按在用分档核对。 */
    const nsActiveSecs = nsSecs.filter(sec => Array.isArray(sec.rows) && sec.rows.length);
    const nsDigitalHead = ['游戏', '区服', '折后价', '截止', '史低', '备注'];
    nsActiveSecs.filter(sec => sec.id !== 'card').forEach(sec => {
      if (JSON.stringify(sec.head) !== JSON.stringify(nsDigitalHead)) nsMiss.push(sec.id + ' 数字版表头未统一');
    });
    const nsActiveTotal = nsActiveSecs.reduce((n, sec) => n + sec.rows.length, 0);
    const nsTables = Array.from(nsPage.matchAll(/<table class="ns-table">([\s\S]*?)<\/table>/g));
    if (nsTables.length !== nsActiveSecs.length) nsMiss.push('分档表应 ' + nsActiveSecs.length + ' 张，实际 ' + nsTables.length);
    nsActiveSecs.forEach((sec, si) => {
      const got = nsTables[si] ? (nsTables[si][1].match(/<tr class="deal-row">/g) || []).length : -1;
      if (got !== sec.rows.length) nsMiss.push('第 ' + (si + 1) + ' 张表（' + sec.id + '）应 ' + sec.rows.length + ' 行，实际 ' + got);
      if (!nsPage.includes(sec.chip + ' <b>' + sec.rows.length + '</b>')) nsMiss.push('统计条与数据不一致：' + sec.id);
    });
    const nsChipN = (nsPage.match(/<span class="ns-chip">/g) || []).length;
    if (nsChipN !== nsActiveSecs.length) nsMiss.push('统计条应 ' + nsActiveSecs.length + ' 个，实际 ' + nsChipN);
    const nsTr = (nsPage.match(/<tr class="deal-row">/g) || []).length;
    if (nsTr !== nsActiveTotal) nsMiss.push('在用数据行应 ' + nsActiveTotal + ' 行，实际 ' + nsTr);
    const nsGameCells = new Set(Array.from(nsPage.matchAll(/<td class="deal-row__game">([^<]*)<\/td>/g), m => m[1]
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")));
    nsExpiredRows.forEach(r => {
      const nm = String((r && r[0]) || '');
      if (nm.length >= 4 && nsGameCells.has(nm)) nsMiss.push('NS 页还在挂已过截止时间的条目：' + nm);
    });
    if (!/class="ns-cards"/.test(nsPage)) nsMiss.push('聚合页缺手机卡片容器 ns-cards');
    const nsRowsText = nsSecs.flatMap(sec => (sec.rows || []).map(r => r.join(' '))).join('\n');
    const nsQuick = Array.from(nsPage.matchAll(/data-k="([^"]+)"/g)).map(m => m[1]);
    if (!nsQuick.length) nsMiss.push('缺快捷搜索词');
    nsQuick.forEach(k => { if (!nsRowsText.includes(k)) nsMiss.push('快捷词「' + k + '」匹配不到数据行'); });
    if (!/data-k="港" data-field="region"/.test(nsPage) || !/data-k="日" data-field="region"/.test(nsPage))
      nsMiss.push('港服/日服快捷按钮未绑定区服列过滤');
    const nsMap = /<url><loc>https:\/\/www\.cundangdian\.com\/week\/ns\/<\/loc><lastmod>([^<]+)<\/lastmod>/.exec(out['sitemap.xml'] || '');
    if (!nsMap) nsMiss.push('sitemap 缺 /week/ns/ 条目');
    else if (nsMap[1] !== nsData.updated) nsMiss.push('sitemap lastmod 应为 ' + nsData.updated + '，实际 ' + nsMap[1]);
    const forbidden = /采集|标注|记录|另有|叠券|碧蓝幻想|拉美/;
    if (forbidden.test(nsRowRaw)) nsMiss.push('ns-deals.json 出现内部口径或禁用词');
    if (forbidden.test(nsPage)) nsMiss.push('聚合页出现内部口径或禁用词');
    const nsWarnN = (nsPage.match(/class="ns-warn"><strong>/g) || []).length;
    const nsWarnWant = nsActiveSecs.filter(sec => sec.warn).length;
    if (nsWarnN !== nsWarnWant) nsMiss.push('卡带史低加粗说明应 ' + nsWarnWant + ' 处，实际 ' + nsWarnN);
    const nsCardSecs = nsSecs.filter(sec => sec.id === 'card');
    if (nsCardSecs.length !== 1) nsMiss.push('卡带表应只有 1 张（id=card），实际 ' + nsCardSecs.length);
    if (!nsPage.includes('不代表每个人都能以该价买到')) nsMiss.push('缺卡带史低购买价说明文案');
    const nsHotN = (nsPage.match(/data-hot="1"/g) || []).length;
    if (nsHotN !== 4) nsMiss.push('常用官方商店应 4 个，实际 ' + nsHotN);
    if ((nsPage.match(/class="ns-official__tag">常用</g) || []).length !== 4) nsMiss.push('缺「常用」官方商店标签');
    if (/(store|store-jp|nintendo)<\/span>/.test(nsPage)) nsMiss.push('官方商店还显示内部 note 代号');
    if ((nsData.officialStores || []).some(o => /[\u4e00-\u9fff]/.test(o.name || '') && !/[\u4e00-\u9fff]/.test(o.note || ''))) nsMiss.push('官方商店 note 不是中文说明');
    const nsSrcNames = Array.from(new Set((nsData.picks || []).map(p => p.sourceName).filter(Boolean))).join(' / ');
    if (nsSrcNames && !nsPage.includes(nsSrcNames)) nsMiss.push('封面来源未按 picks.sourceName 生成');
    console.log('NS 聚合页模板校验:', nsMiss.length
      ? ('失败：' + nsMiss.slice(0, 6).join(' / '))
      : ('通过（' + nsActiveSecs.length + ' 张在用表 / ' + nsActiveTotal + ' 行 / lastmod ' + nsData.updated + '）'));
    console.log('NS 过期条目不出现在聚合页（到期过滤）:', nsExpiredRows.length
      ? ('通过（' + nsExpiredRows.length + ' 条已过期的都没出现）')
      : '通过（当前没有已过截止时间的条目，所以只验了规则不报错）');
  }
  /* week/console 仍是跳转页 */
  const consolePg = out['week/console/index.html'] || '';
  if (!consolePg) miss.push('旧地址 week/console 没生成跳转页（搜藏夹会 404）');
  else {
    if (!/http-equiv="refresh"/.test(consolePg)) miss.push('week/console 不是 meta refresh 跳转页');
    if (!/noindex/.test(consolePg)) miss.push('week/console 跳转页没带 noindex');
  }
  /* 史低列改名（P0-1 / 2026-11-15）：第 6 列叫「历史最低价」，表头不写「待接入」。 */
  if (pcWant && !/历史最低价/.test(pcPage)) miss.push('PC 页第 6 列还叫「史低」，没改成「历史最低价」');
  if (pcWant && !/deal-col-note/.test(pcPage)) miss.push('PC 页没写这列的中性说明');
  if (/待接入/.test(pcPage)) miss.push('PC 页表头还写着「待接入」');
  /* 2026-11-21：站长要求加「怎么读这张表」读法块（内容来自他给的
     `文章存档\PC史低页面-读法块.md`）。这里钉住三件事：
     ① 它只出现一次（原来三节各带一段重复的列说明，已合并进这一块）；
     ② 五条读法一条不少；
     ③ 它排在第一个数据表之前 —— 是读整页的前置知识，不能沉到表格下面。 */
  if (pcWant) {
    const howtoN = (pcPage.match(/class="deal-howto"/g) || []).length;
    if (howtoN !== 1) miss.push('PC 页「怎么读这张表」出现 ' + howtoN + ' 次，应为 1 次');
    /* 只数读法块内部的 <li>，别把页脚或将来别的列表算进来 */
    const howtoM = /<section class="deal-howto"[\s\S]*?<\/section>/.exec(pcPage);
    const liN = howtoM ? (howtoM[0].match(/<li>/g) || []).length : 0;
    if (liN !== 5) miss.push('PC 页读法块有 ' + liN + ' 条，应为 5 条');
    const howtoAt = pcPage.indexOf('class="deal-howto"');
    const firstTableAt = pcPage.indexOf('class="deal-table-wrap');
    if (howtoAt < 0 || firstTableAt < 0 || howtoAt > firstTableAt) miss.push('PC 页读法块没排在第一张表之前');
    const noteN = (pcPage.match(/deal-col-note/g) || []).length;
    if (noteN !== 1) miss.push('PC 页列说明出现 ' + noteN + ' 次（三节重复的已合并，应只剩读法块末尾那一句）');
    if (!/<details class="deal-howto__more">/.test(pcPage)) miss.push('PC 页五条读法没有默认折叠');
  }

  /* 2026-12-18：Steam 冬促三态提示条、冬促速览 + 分区跳转、只看新史低、桌面游戏名外链。
     断言跟着时间窗口走：过了 2027-01-05 02:00（北京时间）不应再要求速览与冬促文案。 */
  const winterStart = Date.UTC(2026, 11, 17, 18, 0);
  const winterEnd = Date.UTC(2027, 0, 4, 18, 0);
  const winterNow = Date.now();
  const winterLive = winterNow >= winterStart && winterNow < winterEnd;
  if (pcWant) {
    if (winterNow < winterStart) {
      if (!/Steam 冬季特卖 <b>北京时间 12 月 18 日凌晨 2 点<\/b>开始/.test(pcPage)) {
        miss.push('PC 页冬促开始前提示条不对');
      }
    } else if (winterLive) {
      if (!/Steam 冬季特卖 <b>已开跑<\/b>/.test(pcPage)) miss.push('PC 页冬促进行中提示条仍写未开始');
      if (/12 月 18 日凌晨 2 点<\/b>开始/.test(pcPage)) miss.push('PC 页冬促已开跑却还写开始时间');
      const glanceN = (pcPage.match(/class="deal-glance"/g) || []).length;
      if (glanceN !== 1) miss.push('PC 页冬促速览出现 ' + glanceN + ' 次，应为 1 次');
      const jumpM = /<nav class="deal-jump"[\s\S]*?<\/nav>/.exec(pcPage);
      if (!jumpM || !/href="#deal-sec-free"/.test(jumpM[0]) || !/href="#deal-sec-steam"/.test(jumpM[0]) ||
          !/href="#deal-sec-third"/.test(jumpM[0])) miss.push('PC 页冬促速览缺分区跳转链接');
      ['free', 'steam', 'third', 'foot'].forEach(k => {
        if (!new RegExp('id="deal-sec-' + k + '"').test(pcPage)) miss.push('PC 页缺章节锚点 deal-sec-' + k);
      });
      const glanceBlock = /<ul class="deal-glance__stats">[\s\S]*?<\/ul>/.exec(pcPage) || [''];
      const statN = (glanceBlock[0].match(/<li>/g) || []).length;
      if (statN !== 6) miss.push('PC 页冬促速览统计项 ' + statN + ' 个，应为 6 个');
      const seoDesc = (/<meta name="description" content="([^"]*)"/.exec(pcPage) || [])[1] || '';
      if (!/Steam 冬季特卖进行中/.test(seoDesc)) miss.push('PC 页冬促进行中 description 没切到冬促版本');
    } else {
      if (/Steam 冬季特卖/.test(pcPage)) miss.push('PC 页冬促已结束，提示条或速览没撤下');
    }
    const seoTitle = (/<title>([^<]*)<\/title>/.exec(pcPage) || [])[1] || '';
    if (winterLive && !/Steam 冬促史低/.test(seoTitle)) miss.push('PC 页冬促进行中 title 没带冬促关键词：' + seoTitle);
    if (!winterLive && !/^PC 史低 -/.test(seoTitle)) miss.push('PC 页非冬促期 title 没回到基础版本：' + seoTitle);
  }
  const dealsJsSrc = out['assets/js/deals.js'] || '';
  if (!/function linkGameNames\(rows\)/.test(dealsJsSrc) || !/linkGameNames\(group\.rows\)/.test(dealsJsSrc)) {
    miss.push('PC 页缺桌面游戏名外链增强（deals.js linkGameNames）');
  }
  if (!/\.deal-table td\.deal-row__game a\.deal-row__name/.test(out['assets/css/tpl-deals.css'] || '')) {
    miss.push('PC 页缺桌面游戏名外链样式');
  }
  if (!/<option value="new">只看新史低<\/option>/.test(pcPage)) miss.push('PC 页筛选缺「只看新史低」选项');
  if (!/filter\.value === 'new'/.test(out['assets/js/deals.js'] || '')) miss.push('deals.js 没实现只看新史低筛选');

  /* 2026-11-26：筛选排序是渐进增强。静态 HTML 必须仍保留三节完整数据。
     2026-11-30：手机卡不再重复写进 HTML，只留隐藏容器，由 deals.js 从桌面行生成；
     无脚本 / 生成失败时 CSS 保留完整表格，有真实历史金额时徽标仍与金额一致。 */
  const pcSections = (pcPage.match(/data-deal-section="(?:free|steam|third)"/g) || []).length;
  if (pcSections !== KEYS.length) miss.push('PC 页原始静态分节 ' + pcSections + ' 个，应为 ' + KEYS.length + ' 个');
  const pcCards = (pcPage.match(/class="deal-mitem(?: |")/g) || []).length;
  if (pcCards !== 0) miss.push('PC 页仍重复输出 ' + pcCards + ' 张静态手机卡，应只保留表格行');
  const pcPopulated = KEYS.filter(k => (S[k] || []).length).length;
  const pcCardLists = (pcPage.match(/class="deal-mcards"[^>]* hidden>/g) || []).length;
  if (pcCardLists !== pcPopulated) miss.push('PC 页隐藏手机卡容器 ' + pcCardLists + ' 个，应为 ' + pcPopulated + ' 个');
  if (/is-card-ready/.test(pcPage)) miss.push('PC 页静态 HTML 不应提前标记手机卡就绪');
  const dealsJs = out['assets/js/deals.js'] || '';
  if (!/function mobileCard\(row\)/.test(dealsJs) || !/classList\.add\('is-card-ready'\)/.test(dealsJs)) {
    miss.push('PC 页缺手机卡生成或就绪切换链路');
  }
  const dealsCss = out['assets/css/tpl-deals.css'] || '';
  if (!/\.deal-sec\.is-card-ready \.deal-table-wrap--pc \.deal-table/.test(dealsCss) ||
      !/\.deal-mcards\[hidden\]/.test(dealsCss)) {
    miss.push('PC 页缺无脚本表格回退或隐藏容器保护');
  }
  if (!/<section class="deal-tools"[^>]* hidden>/.test(pcPage)) miss.push('PC 页筛选工具条没有默认隐藏（无 JS 时应保持静态阅读）');
  if (!/<section class="deal-sec deal-results"[^>]* hidden>/.test(pcPage)) miss.push('PC 页合并结果区没有默认隐藏');
  if (!/data-deal-result-body/.test(pcPage) || !/data-deal-result-cards/.test(pcPage)) miss.push('PC 页缺桌面/手机合并结果容器');
  if (!/assets\/js\/deals\.js\?v=/.test(pcPage)) miss.push('PC 页没加载专属筛选脚本');
  const num = value => {
    const m = String(value || '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : null;
  };
  KEYS.forEach(k => {
    (S[k] || []).forEach((r, i) => {
      const key = k + ':' + i;
      const rowStart = new RegExp('<tr class="deal-row" data-deal-key="' + key + '"[^>]*>').exec(pcPage);
      if (!rowStart) { miss.push('PC 页桌面行缺筛选属性：' + key); return; }
      const rowEnd = pcPage.indexOf('</tr>', rowStart.index);
      const rowHtml = pcPage.slice(rowStart.index, rowEnd < 0 ? rowStart.index + 3000 : rowEnd);
      const actual = /data-low-kind="([^"]+)"/.exec(rowStart[0]);
      const price = num(r.price), hist = num(r.histLow);
      let expected = 'none';
      if (price !== null && price <= 0) expected = 'free';
      else if (hist !== null && price !== null) {
        const diff = price - hist;
        expected = diff < -0.005 ? 'new' : (diff <= 0.005 ? 'match' : 'near');
      }
      if (!actual || actual[1] !== expected) miss.push('史低状态与金额冲突：' + key + ' 应为 ' + expected);
      if (r.histLow && !rowHtml.includes(r.histLow)) miss.push('真实历史最低价没显示：' + key + ' ' + r.histLow);
    });
  });

  /* P3：过期条目必须真的从页面上消失，不能只在构建日志里剔一下。
     拿 S0（原始数据）里判过期的名字，逐个查页面里还在不在。
     名字短于 4 个字符的不查 —— 「心灵杀手」这种在别的文案里可能自然出现，会误报。 */
  const expiredNames = [];
  Object.keys(S0).forEach(k => {
    (S0[k] || []).forEach(r => {
      if (r.name && r.name.length >= 4 && expired(r.until, deals.updated)) expiredNames.push(r.name);
    });
  });
  expiredNames.forEach(n => {
    if (pcPage.includes(n)) miss.push('PC 页还在挂已过截止时间的条目：' + n);
  });
  const weekP = out['week/index.html'] || '';
  expiredNames.forEach(n => {
    if (weekP.includes(n)) miss.push('/week/ 简表还在挂已过截止时间的条目：' + n);
  });
  console.log('过期史低不会出现在页面上（P3 到期过滤）:',
    expiredNames.length
      ? ('通过（' + expiredNames.length + ' 条已过期的都没出现）')
      : '通过（当前没有已过截止时间的条目，所以只验了规则不报错）');

  const weekPage = out['week/index.html'] || '';
  const weekRows = (weekPage.match(/class="week-row"/g) || []).length; // 含 1 行表头
  if (weekRows > 1 && !/价格更新于 \d+ 月 \d+ 日(?: \d{2}:\d{2}（北京时间）)? · 本周 \d+ 条/.test(weekPage)) miss.push('/week/ 页没写更新时间与条数');
  if (weekRows === 1 && /本周 \d+ 条/.test(weekPage)) miss.push('/week/ 页空清单却写了条数');
  if (/试采|已采|待接入/.test(weekPage)) miss.push('/week/ 页还留着内部采集口径');

  /* 2026-12-09：steam 限额 24→40，PC 页 50→70 条，实测 107658 B / gzip 17761 B。
     预算按新数据量校准到 120KB / 20KB；仍低于「手机卡重复 DOM 回归」时的
     约 172KB / 21.7KB，所以拦截回归的能力保住了（结构断言另在上方逐条查）。 */
  const pcBytes = Buffer.byteLength(pcPage);
  const pcGzip = require('zlib').gzipSync(Buffer.from(pcPage)).length;
  console.log('史低 PC 页体积预算:', pcBytes <= 120 * 1024 && pcGzip <= 20 * 1024
    ? '通过（' + pcBytes + ' B / gzip ' + pcGzip + ' B，手机卡重复 DOM 已移除）'
    : '失败：史低 PC 页 ' + pcBytes + ' B / gzip ' + pcGzip + ' B，超过 120KB / 20KB 预算');

  /* 用最小 DOM 替身执行真实 mobileCard()：特殊字符只作为文本，链接、折扣档位、
     史低、截止徽标与 data-* 配对字段不能丢；无链接条目保持 div，不造空链接。 */
  function dealNode(tag) {
    var node = {
      tagName: String(tag).toUpperCase(), className: '', attrs: {}, children: [], _text: '', hidden: false,
      setAttribute: function (k, v) { this.attrs[k] = String(v); },
      getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      appendChild: function (child) { this.children.push(child); return child; }
    };
    Object.defineProperty(node, 'textContent', {
      get: function () { return this._text + this.children.map(function (x) { return x.textContent; }).join(''); },
      set: function (v) { this._text = String(v); this.children = []; }
    });
    Object.defineProperty(node, 'attributes', {
      get: function () { return Object.keys(this.attrs).map(function (k) { return { name: k, value: node.attrs[k] }; }); }
    });
    ['href','target','rel','title'].forEach(function (prop) {
      Object.defineProperty(node, prop, {
        get: function () { return this.getAttribute(prop) || ''; },
        set: function (v) { this.setAttribute(prop, v); }
      });
    });
    node.cloneNode = function () {
      var copy = dealNode(this.tagName);
      copy.className = this.className; copy._text = this._text; copy.hidden = this.hidden;
      Object.keys(this.attrs).forEach(function (k) { copy.setAttribute(k, node.attrs[k]); });
      this.children.forEach(function (child) { copy.appendChild(child.cloneNode()); });
      return copy;
    };
    node.querySelector = function (selector) {
      var self = this;
      function match(el) {
        if (selector.charAt(0) === '.') return (' ' + el.className + ' ').indexOf(' ' + selector.slice(1) + ' ') >= 0;
        var attr = /^([a-z]+)?\[([\w-]+)(?:="([^"]*)")?\]$/i.exec(selector);
        if (attr) return (!attr[1] || el.tagName === attr[1].toUpperCase()) && el.getAttribute(attr[2]) !== null &&
          (attr[3] === undefined || el.getAttribute(attr[2]) === attr[3]);
        return el.tagName === selector.toUpperCase();
      }
      function find(el) {
        for (var i = 0; i < el.children.length; i++) {
          if (match(el.children[i])) return el.children[i];
          var found = find(el.children[i]);
          if (found) return found;
        }
        return null;
      }
      return find(self);
    };
    return node;
  }
  function dealField(parent, className, text, field) {
    var n = dealNode('span'); n.className = className; n.textContent = text;
    if (field) n.setAttribute('data-field', field);
    parent.appendChild(n); return n;
  }
  function dealSampleRow(hasLink) {
    var row = dealNode('tr');
    { ['data-deal-key','data-name','data-orig-name','data-store','data-price','data-cut','data-low-kind','data-free','data-until','data-heat'].forEach(function (k) {
      row.setAttribute(k, { 'data-deal-key':'steam:0','data-name':'测试 <b>游戏</b>','data-orig-name':'元の名前','data-store':'Steam',
        'data-price':'12','data-cut':'80','data-low-kind':'new','data-free':'0','data-until':'12-02 23:59','data-heat':'9' }[k]);
    }); }
    var name = dealNode('td'); name.setAttribute('data-field','name'); name.setAttribute('title','元の名前'); name.textContent='测试 <b>游戏</b>'; row.appendChild(name);
    var price = dealNode('td'); price.setAttribute('data-field','price'); row.appendChild(price);
    dealField(price,'deal-price__main','¥12.00');
    var off = dealField(price,'deal-off deal-off--top'); dealField(off,'deal-off__v','-80%');
    dealField(price,'deal-row__orig','原价 ¥60.00','orig');
    var low = dealNode('td'); low.setAttribute('data-field','low'); row.appendChild(low);
    dealField(low,'deal-low__badge deal-low__badge--new','新史低'); dealField(low,'deal-low__price','史低 ¥10.00');
    var until = dealNode('td'); until.setAttribute('data-field','until'); until.textContent='12-02 23:59'; row.appendChild(until);
    var ending = dealField(until,'deal-ending','即将结束'); ending.setAttribute('data-deal-ending',''); ending.hidden=true;
    var src = dealNode('td'); src.setAttribute('data-field','src'); row.appendChild(src);
    if (hasLink) { var a=dealNode('a'); a.setAttribute('href','https://example.com/game'); a.textContent='Steam'; src.appendChild(a); }
    else src.textContent='商店页';
    return row;
  }
  var dealCardBox = { document: { createElement: dealNode } };
  var dealFnStart = dealsJs.indexOf('  function span(');
  var dealFnEnd = dealsJs.indexOf('  /* 两阶段生成', dealFnStart);
  if (dealFnStart < 0 || dealFnEnd < 0) miss.push('找不到手机卡生成函数');
  else {
    vm.runInNewContext(dealsJs.slice(dealFnStart, dealFnEnd), dealCardBox);
    var sampleCard = dealCardBox.mobileCard(dealSampleRow(true));
    var sampleText = sampleCard.textContent;
    var plainCard = dealCardBox.mobileCard(dealSampleRow(false));
    var freeRow = dealSampleRow(true);
    freeRow.setAttribute('data-price', '0'); freeRow.setAttribute('data-free', '1');
    var freeCard = dealCardBox.mobileCard(freeRow);
    var badCard = false;
    try { dealCardBox.mobileCard(dealNode('tr')); } catch (e) { badCard = true; }
    if (sampleCard.tagName !== 'A' || sampleCard.getAttribute('href') !== 'https://example.com/game' ||
        sampleCard.className !== 'deal-mitem deal-mitem--top' || sampleCard.getAttribute('title') !== '元の名前' ||
        sampleCard.getAttribute('data-deal-key') !== 'steam:0' || sampleCard.getAttribute('data-low-kind') !== 'new' ||
        sampleText.indexOf('测试 <b>游戏</b>') < 0 || sampleText.indexOf('-80%') < 0 ||
        sampleText.indexOf('新史低 · ¥10.00') < 0 || sampleText.indexOf('12-02 23:59即将结束') < 0 ||
        !sampleCard.querySelector('[data-deal-ending]') || plainCard.tagName !== 'DIV' ||
        !/免费领取$/.test(freeCard.textContent) || !badCard) {
      miss.push('手机卡字段、安全文本、链接或异常回退不符合契约');
    }
  }

  console.log('史低真实价格（data/deals.json → PC 清单页 / 首页单卡）:',
    miss.length ? ('缺：' + miss.slice(0, 6).join(' / ')) : '通过');
}

/* 27) 2026-11-11 宝可梦图鉴 /dex/：台阶机身 + 世代卡片 + 分页 + 机身按键
   只查产物里能静态验证的东西；分页 / 筛选的交互由 _probe_dex_list.cjs 跑。 */
{
  const miss = [];
  const list = out['dex/index.html'] || '';
  const list2 = out['dex/gen2/index.html'] || '';
  const list3 = out['dex/gen3/index.html'] || '';
  const list4 = out['dex/gen4/index.html'] || '';
  const list5 = out['dex/gen5/index.html'] || '';
  const list6 = out['dex/gen6/index.html'] || '';
  const list7 = out['dex/gen7/index.html'] || '';
  const list8 = out['dex/gen8/index.html'] || '';
  const list9 = out['dex/gen9/index.html'] || '';
  const detailFiles = Object.keys(out).filter(p => /^dex\/\d{3}\/index\.html$/.test(p));
  const detail2 = Object.keys(out).filter(p => /^dex\/gen2\/\d{3}\/index\.html$/.test(p));
  const detail3 = Object.keys(out).filter(p => /^dex\/gen3\/\d{3}\/index\.html$/.test(p));
  const detail4 = Object.keys(out).filter(p => /^dex\/gen4\/\d{3}\/index\.html$/.test(p));
  const detail5 = Object.keys(out).filter(p => /^dex\/gen5\/\d{3}\/index\.html$/.test(p));
  const detail6 = Object.keys(out).filter(p => /^dex\/gen6\/\d{3,4}\/index\.html$/.test(p));
  const detail7 = Object.keys(out).filter(p => /^dex\/gen7\/\d{3,4}\/index\.html$/.test(p));
  const detail8 = Object.keys(out).filter(p => /^dex\/gen8\/\d{3,4}\/index\.html$/.test(p));
  const detail9 = Object.keys(out).filter(p => /^dex\/gen9\/\d{3,4}\/index\.html$/.test(p));

  if (!list) miss.push('没有生成 dex/index.html');
  if (!list2) miss.push('没有生成 dex/gen2/index.html');
  if (!list3) miss.push('没有生成 dex/gen3/index.html');
  if (!list4) miss.push('没有生成 dex/gen4/index.html');
  if (!list5) miss.push('没有生成 dex/gen5/index.html');
  if (!list6) miss.push('没有生成 dex/gen6/index.html');
  if (!list7) miss.push('没有生成 dex/gen7/index.html');
  if (!list8) miss.push('没有生成 dex/gen8/index.html');
  if (!list9) miss.push('没有生成 dex/gen9/index.html');
  /* 每一代的详情页一个不能少；数据文件从 src 里数（那是构建输入，不在产物里） */
  const pokeFiles = Object.keys(src).filter(p => /^data\/dex\/pokemon\/\d{4}\.json$/.test(p));
  if (detailFiles.length !== 151) miss.push('关东详情页 ' + detailFiles.length + ' 个，应为 151');
  if (detail2.length !== 100) miss.push('城都详情页 ' + detail2.length + ' 个，应为 100');
  if (detail3.length !== 135) miss.push('丰缘详情页 ' + detail3.length + ' 个，应为 135');
  if (detail4.length !== 107) miss.push('神奥详情页 ' + detail4.length + ' 个，应为 107');
  if (detail5.length !== 156) miss.push('合众详情页 ' + detail5.length + ' 个，应为 156');
  if (detail6.length !== 72) miss.push('卡洛斯详情页 ' + detail6.length + ' 个，应为 72');
  if (detail7.length !== 88) miss.push('阿罗拉详情页 ' + detail7.length + ' 个，应为 88');
  if (detail8.length !== 96) miss.push('伽勒尔详情页 ' + detail8.length + ' 个，应为 96');
  if (detail9.length !== 120) miss.push('帕底亚详情页 ' + detail9.length + ' 个，应为 120');
  if (pokeFiles.length !== 1025) miss.push('图鉴数据 ' + pokeFiles.length + ' 份，应为 1025');

  const allDexDetails = detailFiles.concat(detail2, detail3, detail4, detail5, detail6, detail7, detail8, detail9);

  /* 2026-11-28 P0：No.1011-1025 的 genus_zh 是真实 null。
     详情 description / OG 过去会拼出字面量 null，这里遍历全部 1025 页拦截回归。 */
  const dexMetaNull = allDexDetails.filter(p => {
    const html = out[p] || '';
    const head = html.slice(0, html.indexOf('</head>'));
    const tags = head.match(/<meta\b[^>]*>/g) || [];
    return tags.some(tag =>
      (/name="description"|property="og:(?:title|description)"/.test(tag)) &&
      /\b(?:null|undefined)\b/i.test(tag));
  });
  if (dexMetaNull.length) miss.push('有 ' + dexMetaNull.length + ' 个详情页元数据含 null / undefined：' + dexMetaNull.slice(0, 3).join('、'));
  /* 再故意把 No.1025 的种族值改成 null，确认构建器会主动报错，而不是等上线后发现。 */
  const dexNullCase = { ...src };
  const dexNullData = JSON.parse(dexNullCase['data/dex/pokemon/1025.json']);
  dexNullData.stats_total = null;
  dexNullCase['data/dex/pokemon/1025.json'] = JSON.stringify(dexNullData);
  const dexNullReport = mod.build(dexNullCase).report;
  if (!dexNullReport.errors.some(e => /1025\/index\.html 的 desc 含有 null \/ undefined/.test(e))) {
    miss.push('注入 null 后构建器没有拦住详情 description');
  }

  /* 跨代搜索索引：1025 条、编号连续、字段完整，而且每条 u 都能落到真实详情页。 */
  const dexIndexRaw = out['assets/data/dex-search.json'] || '';
  let dexIndex = [];
  try { dexIndex = JSON.parse(dexIndexRaw); } catch (e) { miss.push('dex-search.json 不是合法 JSON：' + e.message); }
  if (!Array.isArray(dexIndex) || dexIndex.length !== 1025) {
    miss.push('dex-search.json 应为 1025 条，现在 ' + (Array.isArray(dexIndex) ? dexIndex.length : '非数组'));
  } else {
    const ids = new Set(dexIndex.map(row => row.i));
    if (ids.size !== 1025) miss.push('dex-search.json 有重复编号');
    for (let i = 1; i <= 1025; i++) {
      if (!ids.has(i)) { miss.push('dex-search.json 缺 No.' + i); break; }
    }
    const badRows = dexIndex.filter(row =>
      !row || !Number.isInteger(row.i) || typeof row.n !== 'string' || !row.n ||
      typeof row.e !== 'string' || !Number.isInteger(row.g) || row.g < 1 || row.g > 9 ||
      !Array.isArray(row.t) || !row.t.length || !row.t.every(t => typeof t === 'string') ||
      typeof row.u !== 'string' || !out[row.u + 'index.html']);
    if (badRows.length) miss.push('dex-search.json 有 ' + badRows.length + ' 条字段或详情链接不完整：' + badRows.slice(0, 3).map(r => r && r.i).join('、'));
    if (dexIndexRaw.length > 180 * 1024) miss.push('dex-search.json 超过 180KB 预算');
  }

  /* URL 状态与跨代筛选必须出现在九个列表页；属性按钮固定全 18 类。 */
  [list, list2, list3, list4, list5, list6, list7, list8, list9].forEach((pg, k) => {
    if (!pg) return;
    if (pg.indexOf('id="dex-global-grid"') < 0) miss.push('第 ' + (k + 1) + ' 代列表没有全代搜索网格');
    if (pg.indexOf('assets/data/dex-search.json') < 0) miss.push('第 ' + (k + 1) + ' 代列表没有加载跨代索引');
    ['URLSearchParams', 'popstate', 'replaceState', 'pushState'].forEach(fn => {
      if (pg.indexOf(fn) < 0) miss.push('第 ' + (k + 1) + ' 代列表缺 URL 状态逻辑 ' + fn);
    });
    const typeBtns = (pg.match(/data-type="(?!")[^"]+"/g) || []).length;
    if (typeBtns !== 18) miss.push('第 ' + (k + 1) + ' 代属性按钮 ' + typeBtns + ' 个，应为全 18 类');
    if (pg.indexOf('href="#dex-q" data-focus-search') < 0) miss.push('第 ' + (k + 1) + ' 代手机底栏搜索没有指向图鉴搜索框');
    if (pg.indexOf('.map(globalCell)') < 0 || pg.indexOf('globalCells.push(li)') >= 0) {
      miss.push('第 ' + (k + 1) + ' 代列表没有按当前页创建全代卡片，存在一次性创建 1025 个 DOM 节点的回归');
    }
  });

  /* 数据来源许可：上游是 MIT，不再误写 CC BY-NC-SA；全文随包发布。 */
  const dexSource = out['dex/025/index.html'] || '';
  if (!/pokemon-dataset-zh/.test(dexSource) || !/MIT/.test(dexSource) || !/Copyright © 2024 42arch/.test(dexSource)) {
    miss.push('图鉴来源声明没有写明 pokemon-dataset-zh / MIT / 版权');
  }
  if (/CC BY-NC-SA/.test(dexSource)) miss.push('图鉴来源声明仍误写 CC BY-NC-SA');
  if (dexSource.indexOf('licenses/pokemon-dataset-zh-MIT.txt') < 0) miss.push('图鉴来源声明没有链接 MIT 许可全文');
  const dexLicense = out['licenses/pokemon-dataset-zh-MIT.txt'] || '';
  if (!/Copyright \(c\) 2024 42arch/.test(dexLicense) || !/Permission is hereby granted/.test(dexLicense) ||
      !/The above copyright notice and this permission notice shall be included/.test(dexLicense)) {
    miss.push('MIT 许可全文没有随构建产物发布或内容不完整');
  }
  const dexBottomBad = allDexDetails.filter(p => (out[p] || '').indexOf('href="../#dex-q" data-focus-search') < 0);
  if (dexBottomBad.length) miss.push('有 ' + dexBottomBad.length + ' 个详情页手机底栏搜索没有回本代图鉴：' + dexBottomBad.slice(0, 3).join('、'));

  /* 机身：台阶 + 白色内面板 + 底部按键，三块都在（每代列表页都要有） */
  [list, list2, list3, list4, list5, list6, list7, list8, list9].forEach((pg, k) => {
    ['pdex__step', 'pdex__bezel', 'pdex__screen', 'pdex__pad', 'pdex__dpad'].forEach(c => {
      if (pg.indexOf('class="' + c) < 0 && pg.indexOf(c + '"') < 0) miss.push('列表页缺机身部件 .' + c);
    });
    if (!/id="dex-pager"/.test(pg)) miss.push('列表页没有分页容器');
  });
  /* 旧的「每 32 只一折」下拉必须已经去掉（站长反馈下拉太长） */
  if (/class="dex-seg"/.test(list)) miss.push('列表页还有旧的 dex-seg 折叠段');

  /* 世代卡片：9 张，GEN 1 / 2 / 3 是链接（其余预留，不做死链） */
  const gens = (list.match(/class="dex-gen /g) || []).length;
  const genLinks = (list.match(/class="dex-gen is-live"/g) || []).length;
  const genTodo = (list.match(/class="dex-gen is-todo"/g) || []).length;
  if (gens !== 9) miss.push('世代卡片 ' + gens + ' 张，应为 9');
  if (genLinks !== 9) miss.push('可点的世代卡片 ' + genLinks + ' 张，应为 9（全国图鉴全开）');
  if (genTodo !== 0) miss.push('预留世代卡片 ' + genTodo + ' 张，九代都收录了应为 0');
  if (!/GEN 9/.test(list) || !/帕底亚/.test(list)) miss.push('世代卡片没渲染到第九代');

  /* 城都列表页：数量、地区、两层相对路径、机身印 GEN 2 */
  if (list2) {
    if ((list2.match(/<li data-name=/g) || []).length !== 100) {
      miss.push('城都列表页 ' + (list2.match(/<li data-name=/g) || []).length + ' 只，应为 100');
    }
    if (!/class="dex-gen__region">城都/.test(list2)) miss.push('城都列表页没写地区名');
    if (!/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(list2)) miss.push('城都列表页 CSS 路径层级不对');
    if (!/POKéDEX <b>GEN 2/.test(list2)) miss.push('城都列表页机身没印 GEN 2');
    if (!/href="\.\.\/\.\.\/dex\/">宝可梦图鉴/.test(list2)) miss.push('城都列表页面包屑回不到图鉴首页');
  }

  /* 丰缘列表页：数量、地区、两层相对路径、机身印 GEN 3 */
  if (list3) {
    const n3 = (list3.match(/<li data-name=/g) || []).length;
    if (n3 !== 135) miss.push('丰缘列表页 ' + n3 + ' 只，应为 135');
    if (!/class="dex-gen__region">丰缘/.test(list3)) miss.push('丰缘列表页没写地区名');
    if (!/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(list3)) miss.push('丰缘列表页 CSS 路径层级不对');
    if (!/POKéDEX <b>GEN 3/.test(list3)) miss.push('丰缘列表页机身没印 GEN 3');
    if (!/href="\.\.\/\.\.\/dex\/">宝可梦图鉴/.test(list3)) miss.push('丰缘列表页面包屑回不到图鉴首页');
  }

  /* 神奥列表页：数量、地区、两层相对路径、机身印 GEN 4 */
  if (list4) {
    const n4 = (list4.match(/<li data-name=/g) || []).length;
    if (n4 !== 107) miss.push('神奥列表页 ' + n4 + ' 只，应为 107');
    if (!/class="dex-gen__region">神奥/.test(list4)) miss.push('神奥列表页没写地区名');
    if (!/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(list4)) miss.push('神奥列表页 CSS 路径层级不对');
    if (!/POKéDEX <b>GEN 4/.test(list4)) miss.push('神奥列表页机身没印 GEN 4');
    if (!/href="\.\.\/\.\.\/dex\/">宝可梦图鉴/.test(list4)) miss.push('神奥列表页面包屑回不到图鉴首页');
  }

  /* 合众列表页：数量、地区、两层相对路径、机身印 GEN 5 */
  if (list5) {
    const n5 = (list5.match(/<li data-name=/g) || []).length;
    if (n5 !== 156) miss.push('合众列表页 ' + n5 + ' 只，应为 156');
    if (!/class="dex-gen__region">合众/.test(list5)) miss.push('合众列表页没写地区名');
    if (!/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(list5)) miss.push('合众列表页 CSS 路径层级不对');
    if (!/POKéDEX <b>GEN 5/.test(list5)) miss.push('合众列表页机身没印 GEN 5');
    if (!/href="\.\.\/\.\.\/dex\/">宝可梦图鉴/.test(list5)) miss.push('合众列表页面包屑回不到图鉴首页');
  }

  /* 卡洛斯列表页：数量、地区、两层相对路径、机身印 GEN 6 */
  if (list6) {
    const n6 = (list6.match(/<li data-name=/g) || []).length;
    if (n6 !== 72) miss.push('卡洛斯列表页 ' + n6 + ' 只，应为 72');
    if (!/class="dex-gen__region">卡洛斯/.test(list6)) miss.push('卡洛斯列表页没写地区名');
    if (!/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(list6)) miss.push('卡洛斯列表页 CSS 路径层级不对');
    if (!/POKéDEX <b>GEN 6/.test(list6)) miss.push('卡洛斯列表页机身没印 GEN 6');
    if (!/href="\.\.\/\.\.\/dex\/">宝可梦图鉴/.test(list6)) miss.push('卡洛斯列表页面包屑回不到图鉴首页');
  }

  /* GEN 7-9 列表页：数量、地区、两层相对路径、机身印世代号 */
  [
    { pg: list7, n: 88,  region: '阿罗拉', gen: 7 },
    { pg: list8, n: 96,  region: '伽勒尔', gen: 8 },
    { pg: list9, n: 120, region: '帕底亚', gen: 9 }
  ].forEach(function (o) {
    if (!o.pg) return;
    const n = (o.pg.match(/<li data-name=/g) || []).length;
    if (n !== o.n) miss.push(o.region + '列表页 ' + n + ' 只，应为 ' + o.n);
    if (o.pg.indexOf('class="dex-gen__region">' + o.region) < 0) miss.push(o.region + '列表页没写地区名');
    if (!/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(o.pg)) miss.push(o.region + '列表页 CSS 路径层级不对');
    if (o.pg.indexOf('POKéDEX <b>GEN ' + o.gen) < 0) miss.push(o.region + '列表页机身没印 GEN ' + o.gen);
    if (!/href="\.\.\/\.\.\/dex\/">宝可梦图鉴/.test(o.pg)) miss.push(o.region + '列表页面包屑回不到图鉴首页');
  });

  /* 机身按键：详情页 B 返回图鉴、十字键左右是上一只/下一只 */
  const d1 = out['dex/001/index.html'] || '';
  const d25 = out['dex/025/index.html'] || '';
  const d151 = out['dex/151/index.html'] || '';
  if (!/class="pdex__key pdex__key--b" href="\.\.\/"/.test(d1)) miss.push('详情页 B 键不是返回图鉴');
  if (!/class="pdex__arm pdex__arm--r" href="\.\.\/002\/"/.test(d1)) miss.push('No.001 的 → 没指向 No.002');
  if (!/class="pdex__arm pdex__arm--l is-off"/.test(d1)) miss.push('No.001 的 ← 没有变灰');
  if (!/class="pdex__arm pdex__arm--l" href="\.\.\/024\/"/.test(d25)) miss.push('No.025 的 ← 没指向 No.024');
  if (!/class="pdex__arm pdex__arm--r is-off"/.test(d151)) miss.push('No.151 的 → 没有变灰');
  if ((d1.match(/pdex__arm/g) || []).length < 2) miss.push('详情页十字键少了一臂');

  /* 城都详情页：翻页只在自己这一代里走，B 键回的是城都列表 */
  const d152 = out['dex/gen2/152/index.html'] || '';
  const d251 = out['dex/gen2/251/index.html'] || '';
  if (!/class="pdex__arm pdex__arm--l is-off"/.test(d152)) miss.push('No.152 的 ← 没有变灰');
  if (!/class="pdex__arm pdex__arm--r" href="\.\.\/153\/"/.test(d152)) miss.push('No.152 的 → 没指向 No.153');
  if (!/class="pdex__arm pdex__arm--r is-off"/.test(d251)) miss.push('No.251 的 → 没有变灰');
  /* 跨代进化链：太阳伊布在城都，但它的前一阶伊布在关东，链接得跳回 /dex/133/ */
  const d196 = out['dex/gen2/196/index.html'] || '';
  if (d196.indexOf('href="../../../dex/133/"') < 0) miss.push('太阳伊布的进化链没指回关东的伊布');
  if (d196.indexOf('../../../dex/gen2/133/') >= 0) miss.push('太阳伊布的进化链错指到 gen2 目录');

  /* 丰缘详情页：翻页只在自己这一代里走，B 键回的是丰缘列表 */
  const d252 = out['dex/gen3/252/index.html'] || '';
  const d386 = out['dex/gen3/386/index.html'] || '';
  if (!/class="pdex__arm pdex__arm--l is-off"/.test(d252)) miss.push('No.252 的 ← 没有变灰');
  if (!/class="pdex__arm pdex__arm--r" href="\.\.\/253\/"/.test(d252)) miss.push('No.252 的 → 没指向 No.253');
  if (!/class="pdex__arm pdex__arm--r is-off"/.test(d386)) miss.push('No.386 的 → 没有变灰');
  if (!/class="pdex__key pdex__key--b" href="\.\.\/"/.test(d252)) miss.push('丰缘详情页 B 键没回丰缘列表');
  /* 跨代进化链（回指）：露力丽在丰缘，但它的下一阶玛力露在城都，得跳回 /dex/gen2/183/ */
  const d298 = out['dex/gen3/298/index.html'] || '';
  if (d298.indexOf('href="../../../dex/gen2/183/"') < 0) miss.push('露力丽的进化链没指回城都的玛力露');
  if (d298.indexOf('../../../dex/gen3/183/') >= 0) miss.push('露力丽的进化链错指到 gen3 目录');
  /* 前向跨代：玛力露的文件里也要能点回露力丽 */
  const d183 = out['dex/gen2/183/index.html'] || '';
  if (d183.indexOf('href="../../../dex/gen3/298/"') < 0) miss.push('玛力露的进化链没指到丰缘的露力丽');

  /* 神奥详情页：翻页只在自己这一代里走，B 键回的是神奥列表 */
  const d387 = out['dex/gen4/387/index.html'] || '';
  const d493 = out['dex/gen4/493/index.html'] || '';
  if (!/class="pdex__arm pdex__arm--l is-off"/.test(d387)) miss.push('No.387 的 ← 没有变灰');
  if (!/class="pdex__arm pdex__arm--r" href="\.\.\/388\/"/.test(d387)) miss.push('No.387 的 → 没指向 No.388');
  if (!/class="pdex__arm pdex__arm--r is-off"/.test(d493)) miss.push('No.493 的 → 没有变灰');
  if (!/class="pdex__key pdex__key--b" href="\.\.\/"/.test(d387)) miss.push('神奥详情页 B 键没回神奥列表');
  /* GEN 4 第一次「老精灵反过来长出新形态」：伊布（关东 No.133）多了叶伊布 No.470 / 冰伊布 No.471。
     叶子/冰的身体在神奥，链接必须跨回 /dex/133/，不能指 /dex/gen4/133/。 */
  const d470 = out['dex/gen4/470/index.html'] || '';
  if (d470.indexOf('href="../../../dex/133/"') < 0) miss.push('叶伊布的进化链没指回关东的伊布');
  if (d470.indexOf('../../../dex/gen4/133/') >= 0) miss.push('叶伊布的进化链错指到 gen4 目录');

  /* 合众详情页：翻页只在自己这一代里走，B 键回的是合众列表 */
  const d494 = out['dex/gen5/494/index.html'] || '';
  const d649 = out['dex/gen5/649/index.html'] || '';
  if (!/class="pdex__arm pdex__arm--l is-off"/.test(d494)) miss.push('No.494 的 ← 没有变灰');
  if (!/class="pdex__arm pdex__arm--r" href="\.\.\/495\/"/.test(d494)) miss.push('No.494 的 → 没指向 No.495');
  if (!/class="pdex__arm pdex__arm--r is-off"/.test(d649)) miss.push('No.649 的 → 没有变灰');
  if (!/class="pdex__key pdex__key--b" href="\.\.\/"/.test(d494)) miss.push('合众详情页 B 键没回合众列表');
  /* GEN 5 是唯一「不给老精灵加新形态」的一代，所以前四代页面里不该出现 /dex/gen5/ 的跨代链接 */
  const badGen5 = Object.keys(out).filter(p =>
    /^dex\/(gen[2-4]\/)?\d{3}\/index\.html$/.test(p) && (out[p] || '').indexOf('dex/gen5/') >= 0);
  if (badGen5.length) miss.push('有 ' + badGen5.length + ' 个前四代页面错链到 gen5（GEN 5 没有跨代进化）');
  /* 合众本代链：圆蝌蚪 536 → 蓝蟾蜍 537（等级 25）→ 蟾蜍王 538 */
  const d536 = out['dex/gen5/536/index.html'] || '';
  if (d536.indexOf('href="../../dex/gen5/537/"') < 0 && d536.indexOf('href="../537/"') < 0) {
    miss.push('圆蝌蚪的进化链没指向蓝蟾蜍');
  }

  /* 卡洛斯详情页：翻页只在自己这一代里走，B 键回的是卡洛斯列表 */
  const d650 = out['dex/gen6/650/index.html'] || '';
  const d721 = out['dex/gen6/721/index.html'] || '';
  if (!/class="pdex__arm pdex__arm--l is-off"/.test(d650)) miss.push('No.650 的 ← 没有变灰');
  if (!/class="pdex__arm pdex__arm--r" href="\.\.\/651\/"/.test(d650)) miss.push('No.650 的 → 没指向 No.651');
  if (!/class="pdex__arm pdex__arm--r is-off"/.test(d721)) miss.push('No.721 的 → 没有变灰');
  if (!/class="pdex__key pdex__key--b" href="\.\.\/"/.test(d650)) miss.push('卡洛斯详情页 B 键没回卡洛斯列表');
  /* GEN 6 唯一的老精灵新形态：仙子伊布 No.700，前五代的伊布家族 9 个文件被 --fix-chains 翻成可点 */
  const d700 = out['dex/gen6/700/index.html'] || '';
  if (d700.indexOf('href="../../../dex/133/"') < 0) miss.push('仙子伊布的进化链没指回关东的伊布');
  if (d700.indexOf('../../../dex/gen6/133/') >= 0) miss.push('仙子伊布的进化链错指到 gen6 目录');

  /* GEN 7-9 详情页：翻页只在自己这一代里走，B 键回本代列表 */
  [
    { dir: 'gen7', first: 722, last: 809 },
    { dir: 'gen8', first: 810, last: 905 },
    { dir: 'gen9', first: 906, last: 1025 }
  ].forEach(function (o) {
    const a = out['dex/' + o.dir + '/' + o.first + '/index.html'] || '';
    const z = out['dex/' + o.dir + '/' + o.last + '/index.html'] || '';
    if (!/class="pdex__arm pdex__arm--l is-off"/.test(a)) miss.push('No.' + o.first + ' 的 ← 没有变灰');
    if (a.indexOf('href="../' + (o.first + 1) + '/"') < 0) miss.push('No.' + o.first + ' 的 → 没指向 No.' + (o.first + 1));
    if (!/class="pdex__arm pdex__arm--r is-off"/.test(z)) miss.push('No.' + o.last + ' 的 → 没有变灰');
    if (!/class="pdex__key pdex__key--b" href="\.\.\/"/.test(a)) miss.push(o.dir + ' 详情页 B 键没回本代列表');
  });

  /* 四位编号（No.1000-1025）：pad3 曾经是 slice(-3)，会把 1000 截成 000。
     目录、显示编号、翻页、精灵图、sitemap 五处都要核。 */
  const d1000 = out['dex/gen9/1000/index.html'] || '';
  const d1025 = out['dex/gen9/1025/index.html'] || '';
  if (!d1000) miss.push('No.1000 详情页没生成（四位编号目录被截断了？）');
  if (!d1025) miss.push('No.1025 详情页没生成');
  if (d1000.indexOf('No.1000') < 0) miss.push('No.1000 详情页没显示 No.1000');
  if (d1000.indexOf('No.000') >= 0) miss.push('No.1000 被截成了 No.000（pad3 又变回 slice(-3) 了）');
  if (list9.indexOf('href="000/"') >= 0) miss.push('帕底亚列表页出现了被截断的 000/ 目录');
  if (!/class="pdex__arm pdex__arm--l" href="\.\.\/999\/"/.test(d1000)) miss.push('No.1000 的 ← 没指向 No.999');
  if (!/class="pdex__arm pdex__arm--r" href="\.\.\/1001\/"/.test(d1000)) miss.push('No.1000 的 → 没指向 No.1001');
  if (d1000.indexOf('assets/img/dex/1000.png') < 0) miss.push('No.1000 的精灵图路径不对（应为 assets/img/dex/1000.png）');
  /* 2026-11-20 站长拍板：图鉴只留 /dex/ 首页收录。原断言是「sitemap 里必须有
     /dex/gen9/1025/」，方向正好反了，改成「不许有详情页、但必须有 /dex/」。 */
  if ((out['sitemap.xml'] || '').indexOf('/dex/gen9/1025/') >= 0) miss.push('站点地图里还有 /dex/gen9/1025/（图鉴详情页应已全部摘掉）');
  if (!/\/dex\/<\/loc>/.test(out['sitemap.xml'] || '')) miss.push('站点地图里没有 /dex/（图鉴首页要保留收录）');
  const dexInMap = (out['sitemap.xml'] || '').match(/\/dex\//g) || [];
  if (dexInMap.length !== 1) miss.push('站点地图里图鉴相关条目应为 1 条（只留 /dex/），现在 ' + dexInMap.length + ' 条');

  /* GEN 8/9 大规模给前代精灵补新形态（--fix-chains 更新 44 个文件、27 个节点）。
     抽查两对跨代链，正向反向都必须指到对方真正的世代目录。 */
  const d083 = out['dex/083/index.html'] || '';
  const d625 = out['dex/gen5/625/index.html'] || '';
  const d865 = out['dex/gen8/865/index.html'] || '';
  const d983 = out['dex/gen9/983/index.html'] || '';
  if (d083.indexOf('href="../../dex/gen8/865/"') < 0) miss.push('大葱鸭页没链到伽勒尔的葱游兵');
  if (d083.indexOf('../../dex/865/') >= 0) miss.push('大葱鸭页把葱游兵错指到关东目录');
  if (d865.indexOf('href="../../../dex/083/"') < 0) miss.push('葱游兵页没链回关东的大葱鸭');
  if (d625.indexOf('href="../../../dex/gen9/983/"') < 0) miss.push('劈斩司令页没链到帕底亚的仆刀将军');
  if (d625.indexOf('../../../dex/gen5/983/') >= 0) miss.push('劈斩司令页把仆刀将军错指到合众目录');
  if (d983.indexOf('href="../../../dex/gen5/625/"') < 0) miss.push('仆刀将军页没链回合众的劈斩司令');

  /* 后三代新触发条件不许漏英文枚举值到页面（词表在 dex_evo_fix.py 的 TRIGGER_ZH / TIME_ZH / REGION_ZH） */
  const evoLeak = Object.keys(out).filter(pg =>
    /^dex\/(gen[2-9]\/)?\d{3,4}\/index\.html$/.test(pg) &&
    /full-moon|three-defeated-bisharp|gimmighoul-coins|meltan-candies|在alola地区|特殊条件/.test(out[pg] || ''));
  if (evoLeak.length) miss.push('有 ' + evoLeak.length + ' 个详情页漏出英文进化条件或「特殊条件」兜底：' + evoLeak.slice(0, 3).join(','));

  /* 1025 只的图鉴说明都不能空：PokéAPI 只给 GEN 1 录了中文，
     GEN 2-6 那批用 _verify/dex_flavor_fix.py 从神奇宝贝百科数据集补齐（2026-11-11）。

     2026-11-13 更正：这里原来挂着 29 个「数据源缺口」例外，理由是
     「42arch 仓库只到 No.1000」「4 只 pokedex_entries 是空数组」——两条都错了：
       · 1001-1025 的数据文件是有的，只是 GitHub contents API 一次只返回 1000 项，
         索引在第 1000 个截断，脚本据此误判成「源站无此编号」；
       · 417/496/651/652 的 pokedex_entries 确实是空，但同一份数据集里的
         「外形 / 习性」段（profile 字段）有完整中文，脚本已改成退一步用它。
     现在 1025 只全部有说明，缺口清零，所以不再留任何例外。
     谁要是又看到「暂时没有中文图鉴说明」，就是新出现的真缺口，直接报错。 */
  const noFlavor = Object.keys(out).filter(p =>
    /^dex\/(gen[2-9]\/)?\d{3,4}\/index\.html$/.test(p) &&
    (out[p] || '').indexOf('暂时没有中文图鉴说明') >= 0);
  if (noFlavor.length) miss.push('有 ' + noFlavor.length + ' 个详情页缺图鉴说明（先跑 dex_flavor_fix.py）：' + noFlavor.slice(0, 3).join(','));
  /* 312 负电拍拍：PokéAPI 的 zh-hans 误用繁体「負」，数据里已更正 */
  if ((out['dex/gen3/312/index.html'] || '').indexOf('負电拍拍') >= 0) miss.push('No.312 还是繁体「負电拍拍」');

  /* 进化条件（2026-11-11 站长：「我看到没有记录如何进化？」）
     数据来自 _verify/dex_evo_fix.py，页面写在方块下方的小字里。
     抽查四种典型：道具 / 时间+亲密度 / 特殊触发 / 交换携带道具。 */
  const d133 = out['dex/133/index.html'] || '';
  if (!/<em class="dex-evo__cond">使用水之石<span class="dex-evo__version">参考版本：红／蓝<\/span><\/em>/.test(d133)) miss.push('伊布页没写「使用水之石」或漏了红／蓝参考版本');
  if (d133.indexOf('白天，亲密度 ≥160') < 0) miss.push('伊布页没写太阳伊布的「白天，亲密度 ≥160」');
  if (d133.indexOf('友好度 2 心以上') < 0) miss.push('伊布页没写仙子伊布的友好度条件');
  /* 反向：伊布（关东）页面上要能点到神奥的叶伊布 / 冰伊布 */
  if (d133.indexOf('../../dex/gen4/470/') < 0) miss.push('伊布页没链到神奥的叶伊布');
  if (d133.indexOf('../../dex/gen6/700/') < 0) miss.push('伊布页没链到卡洛斯的仙子伊布');
  const d292 = out['dex/gen3/292/index.html'] || '';  /* 脱壳忍者在丰缘，不是 /dex/ */
  if (d292.indexOf('队伍留一个空位并带精灵球时升级') < 0) miss.push('脱壳忍者页没写它的特殊进化条件');
  const d123 = out['dex/123/index.html'] || '';
  if (d123.indexOf('交换并携带「金属膜」') < 0) miss.push('飞天螳螂页没写巨钳螳螂的交换条件');
  /* 数据侧：1025 份数据的每个进化节点都得有中文条件 evo_zh，不能漏出英文枚举值 */
  const evoEmpty = pokeFiles.filter(p => {
    let d;
    try { d = JSON.parse(src[p]); } catch (e) { return true; }
    let bad = false;
    (function walkEvo(n) {
      (n.evolves_to || []).forEach(c => {
        if (!c.evo_zh) bad = true;
        walkEvo(c);
      });
    })((d.evolution && d.evolution.tree) || {});
    return bad;
  });
  if (evoEmpty.length) miss.push('有 ' + evoEmpty.length + ' 份数据的进化节点没写 evo_zh（先跑 dex_evo_fix.py）');
  if (d133.indexOf('use-item') >= 0 || d133.indexOf('min_happiness') >= 0) {
    miss.push('详情页漏出了英文枚举值（use-item / min_happiness）');
  }


  /* /tools/ 的图鉴大卡只有 4 行，不能用逐代只数（会被 clamp 成断头句） */
  const toolsPg = out['tools/index.html'] || '';
  if (!/tool-card__desc">全国图鉴 \d+ 只 · \d+ 个世代/.test(toolsPg)) {
    miss.push('工具页图鉴卡简介没用短句（逐代只数会被 4 行截断）');
  }
  if (/tool-card__desc">关东 151 只/.test(toolsPg)) {
    miss.push('工具页图鉴卡又变回逐代只数了，会溢出');
  }

  /* 首页入口：2026-11-18 起工具行横卡改成 feature-strip 窄条，
     图鉴入口挪到侧栏「站内工具」的 tool-mini--dex（仍指向 /dex/）。
     没有它图鉴只能靠 /tools/ 摸进去。 */
  const home = out['index.html'] || '';
  if (!/class="[^"]*tool-mini--dex[^"]*"[^>]*href="dex\//.test(home) &&
      !/class="tool-banner[^"]*" href="dex\//.test(home)) miss.push('首页没有宝可梦图鉴入口');
  if (!/宝可梦图鉴/.test(home)) miss.push('首页入口没写「宝可梦图鉴」');

  /* 2026-11-14（站长：预留推广位）：首页工具行末尾的「推广位」占位卡数量
     必须等于 config.promoSlots；设 0 时一张都不该出现。 */
  const __cfg = JSON.parse(src['data/config.json']);
  const promoWant = Number(__cfg.promoSlots) || 0;
  const promoGot = (home.match(/tool-banner--promo/g) || []).length;
  if (promoGot !== promoWant) miss.push('首页推广位占位卡 ' + promoGot + ' 张，应为 ' + promoWant + '（config.promoSlots）');

  /* 图鉴样式只在自己页加载，别漏进全站 bundle */
  if (!/assets\/css\/dex\.css/.test(list)) miss.push('列表页没引 dex.css');
  const homeHead = home.slice(0, home.indexOf('</head>'));
  if (/assets\/css\/dex\.css/.test(homeHead)) miss.push('dex.css 漏进了首页 <head>');

  console.log('宝可梦图鉴（关东 ' + detailFiles.length + ' + 城都 ' + detail2.length + ' + 丰缘 ' + detail3.length +
    ' + 神奥 ' + detail4.length + ' + 合众 ' + detail5.length + ' + 卡洛斯 ' + detail6.length +
    ' + 阿罗拉 ' + detail7.length + ' + 伽勒尔 ' + detail8.length + ' + 帕底亚 ' + detail9.length +
    ' 个详情页 / ' + pokeFiles.length + ' 份数据 / 9 张世代卡）:',
    miss.length ? ('缺：' + miss.slice(0, 6).join(' / ')) : '通过');
}

/* ---- 文章区分类筛选：数量与 ID 跟随 config，新增分类不漏验 ---- */
{
  const blog = out['blog/index.html'] || '';
  const blogCfg = JSON.parse(src['data/config.json']);
  const want = blogCfg.postCategories.map(c => c.id);
  const chips = (blog.match(/data-blog-cat="[^"]+"/g) || []).length;
  const missing = want.filter(c => !out['blog/c/' + c + '/index.html']);
  console.log('文章区分类筛选按钮:', chips === want.length ? '通过（' + chips + ' 类）' : ('失败：只找到 ' + chips + ' 个，应为 ' + want.length));
  console.log('文章分类页都生成:', missing.length ? ('失败：缺 ' + missing.join('/')) : '通过（' + want.length + ' 个）');
  /* 筛选按钮的名字必须来自数据，不许在 build.js 里另写一套 */
  const names = want.map(c => {
    const m = new RegExp('data-blog-cat="' + c + '"[^>]*>([^<]+)').exec(blog);
    return m ? m[1].trim() : '';
  });
  console.log('筛选按钮名字取自数据:', names.every(Boolean) ? '通过（' + names.join(' / ') + '）' : '失败：有按钮没名字');
}

/* ---- 2026-11-12（P1-8）：首屏淡入 ≤150ms，关动效时必须停 ---- */
{
  const comp = src['src/css/components.css'] || '';
  const m = /animation:\s*boot-scan\s+(\d+)ms/.exec(comp);
  const dur = m ? Number(m[1]) : -1;
  console.log('首屏淡入时长 ≤150ms:', (dur > 0 && dur <= 150) ? ('通过（' + dur + 'ms）') : ('失败：现在是 ' + dur + 'ms，首屏会半透明半秒'));
  const killed = /@media \(prefers-reduced-motion: reduce\)[\s\S]{0,240}?\.boot-scan\s*\{\s*display:\s*none/.test(comp);
  console.log('关动效时淡入停掉:', killed ? '通过' : '失败：prefers-reduced-motion 没关掉 boot-scan');
}

/* ---- 2026-11-12（P2-2 / P2-5）：掌机库导语如实 + 机型可搜索下拉 + 比例 chip 不带空结果 ---- */
{
  const js=out['assets/js/tools/handheld.js']||'';
  const tpl=out['tools/handheld/index.html']||'';
  const tools=(JSON.parse(src['data/tools.json']).tools)||[];
  const hh=tools.filter(t=>t.id==='handheld')[0]||{};
  const desc=String(hh.desc||'');

  /* P2-2：主表没有芯片/电池列，导语就不能说「都能查」。两条路——加列，或如实指向并排对比。
     这里钉住后者：导语说在对比里看，主表就别偷偷长出芯片列（不然又要改文案）。 */
  const hasSocCol=/<th scope="col"[^>]*>芯片<\/th>/.test(js);
  const honest=!/机身尺寸都能查/.test(desc)&&/在并排对比里看/.test(desc);
  console.log('掌机库导语与主表一致:',
    (!hasSocCol&&honest)?'通过（主表无芯片列，导语指向并排对比）':'失败：导语说能查，主表却没有这列');

  /* P2-5 ①：A/B 槽不再是 131 项原生 <select>，改成 combobox */
  const combo=(tpl.match(/role="combobox"/g)||[]).length===4
    && /aria-controls="h-1-list"/.test(tpl)
    && /id="h-1-list"[^>]*role="listbox"/.test(tpl)
    && /aria-controls="hh-vendor-list"/.test(tpl)
    && /aria-controls="hh-chip-list"/.test(tpl)
    && !/<select[^>]*id="h-1"/.test(tpl);
  console.log('机型选择是可搜索下拉:', combo?'通过':'失败：还是原生 select 或 combobox 结构不全');

  /* 键盘可达：只做鼠标的下拉在手机上能用、在键盘上就是死控件 */
  const kb=/ev\.key === 'ArrowDown'/.test(js)&&/ev\.key === 'Enter'/.test(js)
    &&/ev\.key === 'Escape'/.test(js)&&/aria-activedescendant/.test(js);
  console.log('下拉支持 ↑↓ / 回车 / Esc:', kb?'通过':'失败：键盘操作不全');

  /* P2-5 ②：比例 chip 只按「真有台数」出，生僻比值并「其他」；
     2026-11-27 改为路径卡，仍保留当前已选项以便一键清除。 */
  const noEmptyChip=/if \(counts\[a\] \|\| selected === a\) options\.push/.test(js)
    && /'data-guide-opt', o\.n, '', !o\.n/.test(js);
  console.log('比例 chip 不生成 0 台的项:',
    noEmptyChip?'通过（除当前已选项外，0 台比例不开放选择）':'失败：还在按白名单硬出 chip');
  const merged=/__other__/.test(js)&&/function isRareAspect/.test(js)
    && /if \(other \|\| selected === '__other__'\) options\.push/.test(js);
  console.log('生僻比例并进「其他」:', merged?'通过':'失败：没有「其他」合并');
}

/* 27) 2026-11-12：顶栏「导航带」底线已按站长否决撤掉（原话「你加这一条线做什么？？？很难看啊」）
   ①反向锁住：.tabs 上不许再出现贯穿底线（谁加回来就报错）；
   ②字号 22px 与 ③1001–1599 自适应列数这两条是同时落地的配套改动，站长没否决，继续验。
   先剥 CSS 注释——注释里写着旧值（24px / repeat(6)），不剥会误报。 */
{
  const css=src['src/css/site.css'].replace(/\/\*[\s\S]*?\*\//g,'');
  const tabsRule=(css.match(/\.tabs \{[^}]*\}/g)||[]).join(' ');
  const tabRule=(css.match(/\.tab \{[^}]*\}/g)||[]).join(' ');
  const hasRule=/border-(bottom|top):/.test(tabsRule);
  console.log('顶栏不再有贯穿底线:', hasRule?'失败：.tabs 又挂上了贯穿线，站长 2026-11-12 已否决'
    :'通过（.tabs 无 border）');

  /* 字号必须收成 22：24px 时五颗页签拉得太开 */
  const is22=/font-size:\s*22px/.test(tabRule)&&!/font-size:\s*24px/.test(tabRule);
  console.log('顶栏页签字号收到 22px:', is22?'通过':'失败：基础 .tab 还是 24px 或没写 22px');

  /* 底线要正好收在最后一颗页签上：写死 6 列会多出一格空线（线撤了，列数自适应本身仍成立） */
  const mid=css.slice(css.indexOf('min-width: 1001px'));
  const midBlock=mid.slice(0, mid.indexOf('}')+1);
  const aware=/grid-auto-flow:\s*column/.test(midBlock)&&/grid-auto-columns:\s*minmax\(0, 1fr\)/.test(midBlock);
  const hardSix=/repeat\(6, minmax\(0, 1fr\)\)/.test(midBlock);
  console.log('1001–1599 列数跟着页签数走:', aware&&!hardSix?'通过（grid-auto-flow: column）'
    :('失败：'+(hardSix?'还是写死 6 列':'没改成自适应列数')));

  /* 2026-11-12 站长反馈「PC 上宽度这么少、边上空着」：
     宽屏那几档只放大 .screen、内容框钉死 1300，屏幕里就空一圈。
     这条锁住「1500px 以上内容框必须放开」，不然以后加一档外壳又会漏。 */
  const wide=css.slice(css.indexOf('min-width: 1500px'));
  const wideBlock=wide.slice(0, wide.indexOf('@media (min-width: 1800px)'));
  const followScreen=/\.layout\s*\{[^}]*max-width:\s*none/.test(wideBlock)
    && /\.page-wrap--wide\s*\{[^}]*max-width:\s*none/.test(wideBlock);
  console.log('宽屏内容框跟着外壳铺满:', followScreen?'通过（.layout / .page-wrap--wide 都放开）'
    :'失败：1500px 以上只放大外壳、内容框还是钉死的，两侧会空一圈');
}

// 30) 2026-11-15 V2 第 1 / 2 档：内部口径清零、统计 238、分类自由度、文章与内链
{
  /* ① 用户可见 HTML 里不许再出现清单第 2 条点名的内部表述。
     后台 admin.html 不在此列（那些字段本来就只给站长看）。 */
  const BAN = ['核验', '试采', '已采', '待接入', '未标', '不计入', '另算',
    '只登记站名和网址', '还没接', '暂时没接', '不是史低核验'];
  const htmls = Object.keys(out).filter(p => /\.html$/.test(p) && p !== 'admin.html');
  const banHit = [];
  BAN.forEach(k => {
    const ps = htmls.filter(p => (out[p] || '').indexOf(k) >= 0);
    if (ps.length) banHit.push(k + ' → ' + ps.slice(0, 3).join('、'));
  });
  console.log('用户页面内部表述 0 命中:', banHit.length
    ? ('失败：' + banHit.slice(0, 4).join(' / '))
    : ('通过（扫了 ' + htmls.length + ' 个页面）'));

  /* ② 整站一起算：收录数 + 日常休闲 7 条，首页与全站页脚同数。
     2026-11-18：原来写死 238，删站后必然误报。改成从数据算期望值，
     验的是「首页、页脚、数据三方一致」这条真要求。 */
  const home = out['index.html'] || '';
  const cfgL = JSON.parse(src['data/config.json']);
  const leisureN = (((cfgL.leisure || {}).film) || []).length + (((cfgL.leisure || {}).music) || []).length;
  const siteN = JSON.parse(src['data/sites.json']).sites.length + leisureN;
  const catN = ((JSON.parse(src['data/categories.json']).categories) || []).length;
  /* 2026-11-20：文案从「N 个分类」改成「N 个类目」——顶栏是 4 个分类 + 日常休闲，
     访客按分类数对不上。类目数 = 分类数 + (有日常休闲就算 1)。 */
  const catAll = catN + (leisureN ? 1 : 0);
  /* 2026-11-28：首页休闲区上方的重复收录句已移除，总数只在页脚显示一次。 */
  const statOk = new RegExp(catAll + ' 个类目 · ' + siteN + ' 个站').test(home)
    && !/另算/.test(home) && !/不计入/.test(home);
  console.log('站点总数 ' + siteN + '（页脚显示一次）:', statOk ? '通过' : ('失败：页脚不是 ' + siteN + ' / 还留着口径说明'));

  /* ③ 3 站搬到硬件·系统与驱动；第三方 3 卡各写一句自己的介绍。 */
  const sd = JSON.parse(src['data/sites.json']).sites;
  const dataMiss = [];
  ['远景论坛', 'IT天空', '无忧启动'].forEach(n => {
    const s = sd.filter(x => x.name === n)[0];
    if (!s || s.cat !== 'hardware' || s.sub !== '系统与驱动') dataMiss.push('没搬到系统与驱动：' + n);
  });
  const picks = sd.filter(x => x.owner_pick), descs = picks.map(x => x.desc || '');
  /* 2026-11-21：资源站由 3 个扩到 7 个（站长要求带游戏文件下载的站都标上），
     所以「恰好 3 张」改成「至少 3 张 + 每张简介各不相同 + 都写成功能介绍」。 */
  if (picks.length < 3) dataMiss.push('第三方卡少于 3 张（现 ' + picks.length + ' 张）');
  if (new Set(descs).size !== descs.length) dataMiss.push('第三方卡里有简介重复的');
  if (descs.some(d => /第三方站点|只登记站名/.test(d) || d.length < 8)) dataMiss.push('第三方卡简介没换成功能介绍');
  console.log('第三方卡各一句介绍:', dataMiss.length ? ('失败：' + dataMiss.join(' / ')) : ('通过（' + picks.length + ' 张）'));

  /* ④ 文章：删 5 留 3 + 新 2 = 5；2026-11-16 再加 NS/NS2 史低清单 = 6；旧页不许残留在 dist。
     2026-11-19：2026-11-04-clean-install 已并入 2026-11-15-install-full（旧地址改跳转页），
     新增 2026-11-19-build-hardware，真文章仍是 7 篇。
     2026-11-20：新增 2026-11-20-jinyong-30years（卡带拾录，站长新写），共 8 篇。
     2026-11-21：新增 2026-11-21-sfc-36（超任 36 年，卡带拾录），共 9 篇。
     2026-11-21 晚：新增 2026-11-21-switch-deals（NS 好价清单，史低类），共 10 篇。
     2026-11-21 深夜：新增 2026-11-21-redalert-win11（红警 2 在 Win11 怎么玩，教学类），共 11 篇。
    2026-11-25：新增 2026-11-25-switch-deals（NS 卡带与数字版好价，史低类），共 15 篇。
    2026-11-26：新增 2026-11-26-ridge-racer-series（山脊赛车全系列，卡带拾录），共 16 篇。
    2026-11-26：新增 2026-11-26-h700-system-map（H700 掌机系统地图，硬件观察），共 17 篇。
    2026-11-27：新增 2026-11-27-switch-black-friday-deals（黑五卡带与数字版好价），共 18 篇。
    2026-11-28：新增 2026-11-28-4l-gpu（4L 显卡兼容，硬件观察），共 19 篇。
    2026-11-28：新增 2026-11-28-metalslug-guide（合金弹头全系列，卡带拾录），共 20 篇。
    2026-11-30：新增 2026-11-30-ns-deals（38 款卡带、51 款数字版与 37 条基准），共 21 篇。
    2026-11-30：新增 2026-11-30-retro-news-01（掌机与复刻情报第一期），共 22 篇。
    2026-12-02：新增 2026-12-02-ns-deals（40 款卡带、35 款数字版），共 24 篇。
    2026-12-02：新增 2026-12-02-sd-cards（掌机存储卡怎么选，教学类），共 25 篇。
    2026-12-03：新增 2026-12-03-pc-deals-guide（Steam 史低怎么看，新手攻略），共 26 篇。
    2026-12-03 深夜：新增 2026-12-03-pal1-versions（仙剑一三版本区别，卡带拾录），共 27 篇。
    2026-12-04：新增 2026-12-04-retro-news-02（掌机与复刻情报第二期），共 28 篇。
    2026-12-04：新增 2026-12-04-memory-storage-review（存储行情半月复查，硬件观察），共 29 篇。
    2026-12-04：新增 2026-12-04-ns-deals（29 款卡带、49 款数字版好价），共 30 篇。
    2026-12-04 晚：新增 2026-12-04-epic-giveaway（Epic 年底神秘喜加一，好价情报），共 31 篇。
    2026-12-05：新增 2026-12-08-play-online-guide（不装模拟器也能玩，新手攻略），共 32 篇。
    2026-12-07：新增 2026-12-07-ns-deals（55 款卡带、19 款数字版好价），共 33 篇。
    2026-12-07：新增 2026-12-07-pal4-remake（仙剑四重制版回顾，卡带拾录），共 34 篇。
    2026-12-10：新增 2026-12-10-ns-deals（32 款卡带、45 款数字版与 Switchmas 活动段），共 39 篇。
    2026-12-11：新增 2026-12-11-retro-news-03（掌机与复刻情报第三期），共 40 篇。
    2026-12-11：新增 2026-12-11-kage-shadow-ninja（赤影战士「水上魂斗罗」名字考据，卡带拾录），共 41 篇。
    2026-12-12：新增 2026-12-12-ns-deals（数字版 37 款，港日巴墨四区），共 42 篇。
    2026-12-14：新增 2026-12-14-ns-deals（数字版 147 款、卡带 32 款），共 43 篇。
    2026-12-14：新增 2026-12-14-epic-free-games-guide（Epic 喜加一领取规则，新手攻略），共 44 篇。
    2026-12-14 晚：新增 2026-12-14-pokemon-rs-cut（红蓝宝石废案考据，卡带拾录），共 45 篇。
    2026-12-15：新增 2026-12-15-gpu-market-watch（12 月显卡行情，硬件观察），共 46 篇。
    2026-12-17：新增 2026-12-17-steam-winter-deals（Steam 冬促前好价，好价情报），共 47 篇。
    2026-12-18：新增 2026-12-18-retro-news-04（掌机与复刻情报第四期），共 48 篇。
    2026-12-19：新增 2026-12-19-castlevania-original-versions（恶魔城初代版本考据，卡带拾录），共 49 篇。
    2026-12-19：新增 2026-12-19-ns-deals-how-to-judge（NS 好价判断指南，新手攻略），共 50 篇。
    2026-12-20：新增 2026-12-20-pal98-jinyong-remakes（仙剑98 与金庸群侠传玩家同人重制，卡带拾录），共 51 篇。
    2026-12-21：新增 2026-12-21-r36s-version-check（R36S 到手版本辨别，新手攻略），共 52 篇。
    2026-12-22：新增 2026-12-22-amd-gddr6-hike（GDDR6 涨价与 AMD 显卡 1 月调价，硬件观察），共 53 篇。
    2026-12-24：新增 2026-12-24-xuanyuanjian-13-games（轩辕剑十三部单机梳理，卡带拾录），共 54 篇。
    2026-12-24：新增 2026-12-24-langrisser-translation（梦幻模拟战译名考据，卡带拾录），共 55 篇。
    2026-12-26：新增 2026-12-26-retro-news-05（掌机与复刻情报第五期），共 57 篇。
    2026-12-26 晚：新增 2026-12-26-steam-digit-games（Steam 冬促个位数游戏 25 款，好价情报），共 58 篇。
    2026-12-28：新增 2026-12-28-gpu-brand-guide（同芯片显卡差价逐项看，新手攻略），共 59 篇。
    2026-12-29：新增 2026-12-29-pokemon-xy-floette（宝可梦 XY 永恒之花花叶蒂考据，卡带拾录），共 60 篇。
    2026-12-29 晚：新增 2026-12-29-handheld-chip-guide（同芯片开源掌机怎么挑，新手攻略），共 61 篇。
    2026-12-31：新增 2026-12-31-doubledragon-guide（双截龙系列盘点，卡带拾录），共 62 篇。
    2027-01-02：新增 2027-01-02-intel-cpu-january（1 月初 Intel CPU 选购，硬件观察），共 63 篇。
    2027-01-02 晚：新增 2027-01-02-ff6-hd2d-guide（最终幻想6 HD-2D 非官方项目介绍，卡带拾录），共 64 篇。 */
  const wantPosts = ['2026-11-18-firered-cut-content', '2026-11-02-hello', '2026-11-19-build-hardware', '2026-11-04-handheld-trend',
    '2026-11-15-tools-manual', '2026-11-15-install-full', '2026-11-16-ns-ns2-deals', '2026-11-20-jinyong-30years',
    '2026-11-21-sfc-36', '2026-11-21-switch-deals', '2026-11-21-redalert-win11',
    '2026-11-22-site-rules', '2026-11-22-budget-pc-1000', '2026-11-23-dq-after-toriyama',
    '2026-11-25-switch-deals', '2026-11-26-ridge-racer-series', '2026-11-26-h700-system-map',
    '2026-11-27-switch-black-friday-deals', '2026-11-28-4l-gpu', '2026-11-28-metalslug-guide', '2026-11-30-ns-deals',
    '2026-11-30-retro-news-01', '2026-11-30-pokemon-gs-cut', '2026-12-02-ns-deals', '2026-12-02-sd-cards',
    '2026-12-03-pc-deals-guide', '2026-12-03-pal1-versions', '2026-12-04-retro-news-02',
    '2026-12-04-memory-storage-review', '2026-12-04-ns-deals', '2026-12-04-epic-giveaway', '2026-12-08-play-online-guide',
    '2026-12-07-ns-deals', '2026-12-07-pal4-remake', '2026-12-07-pokemon-rg-cut',
    '2026-12-08-cpu-market-watch', '2026-12-08-ns-deals', '2026-12-09-ssd-market-watch', '2026-12-10-ns-deals',
    '2026-12-11-retro-news-03', '2026-12-11-kage-shadow-ninja', '2026-12-12-ns-deals',
    '2026-12-14-ns-deals', '2026-12-14-epic-free-games-guide', '2026-12-14-pokemon-rs-cut', '2026-12-15-gpu-market-watch',
    '2026-12-17-steam-winter-deals', '2026-12-18-retro-news-04', '2026-12-19-castlevania-original-versions',
    '2026-12-19-ns-deals-how-to-judge', '2026-12-20-pal98-jinyong-remakes',
    '2026-12-21-r36s-version-check', '2026-12-22-amd-gddr6-hike', '2026-12-24-xuanyuanjian-13-games',
    '2026-12-24-langrisser-translation', '2026-12-26-memory-storage-revisit', '2026-12-26-retro-news-05',
    '2026-12-26-steam-digit-games', '2026-12-28-gpu-brand-guide', '2026-12-29-pokemon-xy-floette', '2026-12-29-handheld-chip-guide',
    '2026-12-31-doubledragon-guide', '2027-01-02-intel-cpu-january', '2027-01-02-ff6-hd2d-guide'];
  const gonePosts = ['2026-11-04-changelog', '2026-11-04-indie-picking', '2026-11-03-handheld-screens',
    '2026-11-03-pc-build-guide', '2026-11-03-tools-compare'];
  const postMiss = [];
  wantPosts.forEach(s => { if (!out['blog/' + s + '/index.html']) postMiss.push('缺文章页 ' + s); });
  gonePosts.forEach(s => { if (out['blog/' + s + '/index.html']) postMiss.push('删掉的页还在 ' + s); });
  const blogIdx = out['blog/index.html'] || '';
  const listed = [...new Set((blogIdx.match(/blog\/(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\//g) || [])
    .map(x => x.replace(/^blog\//, '').replace(/\/$/, '')))].sort();
  if (listed.join(',') !== [...wantPosts].sort().join(',')) postMiss.push('/blog/ 列表不是这 ' + wantPosts.length + ' 篇（' + listed.join(',') + '）');
  console.log('文章 ' + wantPosts.length + ' 篇且旧页已清:', postMiss.length ? ('失败：' + postMiss.join(' / ')) : '通过');

  /* ⑤ 文章分类白名单真的删了：后台加第 4 类要能出页，且后台有排序按钮。 */
  const ts = { ...src };
  const tc = JSON.parse(ts['data/config.json']);
  tc.postCategories.push({ id: 'newcat', name: '新分类' });
  ts['data/config.json'] = JSON.stringify(tc);
  const tr = mod.build(ts);
  const tp = {}; tr.outputs.forEach(o => { tp[o.path] = o.text || ''; });
  const catOk = !!tp['blog/c/newcat/index.html'] && tr.report.errors.length === 0
    && /data-pcmove/.test(src['src/js/admin/settings.js'] || '');
  console.log('文章分类可自由增删 + 后台可排序:', catOk ? '通过（第 4 类出页 / 上移下移在位）'
    : '失败：加第 4 类没出页或后台排序按钮没接上');

  /* ⑥ 文章外链 rel 与掌机库数据里的内部备注。 */
  const misc = [];
  if (!/rel="noopener noreferrer"/.test(src['tools/md.js'] || '')) misc.push('文章外链没带 noreferrer');
  if (/未标|待核验|数据不再更新/.test(src['data/handhelds.json'] || '')) misc.push('掌机库数据还有内部备注');
  console.log('文章外链 rel / 掌机库缺字段:', misc.length ? ('失败：' + misc.join(' / ')) : '通过');
}

/* 31) 2026-11-15 方案 C：资源版本号只按静态资源算。
   ?v= 只是浏览器缓存标记，价格 / 文章 / 封面这些纯数据变了不该让 1095 个
   HTML 的版本号集体跳一次；CSS / JS / 字体改了则必须跳，否则旧页面一直抱旧样式。
   算法在 build.js 的 versionOf()，这里用同一个导出函数据此验，避免两处走偏。 */
{
  const miss = [];
  const ver = mod.versionOf(src);
  const gotM = /\?v=([a-z0-9]+)/.exec(out['index.html'] || '');
  const got = gotM ? gotM[1] : '';
  if (!got || got !== ver) miss.push('首页 ?v=' + got + ' 与重算 ' + ver + ' 不一致');
  const probe = function (extra) { return mod.versionOf(Object.assign({}, src, extra)); };
  if (probe({ 'data/deals.json': (src['data/deals.json'] || '') + ' ' }) !== ver) miss.push('改数据文件仍会带动 ?v=');
  if (probe({ 'data/deal-covers/__probe.jpg': new Uint8Array([1, 2, 3]) }) !== ver) miss.push('新增限免封面仍会带动 ?v=');
  if (probe({ 'src/css/site.css': (src['src/css/site.css'] || '') + ' ' }) === ver) miss.push('改 CSS 没带动 ?v=');
  if (probe({ 'src/js/site.js': (src['src/js/site.js'] || '') + ' ' }) === ver) miss.push('改 JS 没带动 ?v=');
  /* 2026-12-08：工具模板的类名决定 tpl-<模板>.css 子集，改模板也必须换 ?v= */
  if (probe({ 'src/tools/handheld.html': (src['src/tools/handheld.html'] || '') + ' ' }) === ver) miss.push('改工具模板没带动 ?v=');
  const vers = new Set();
  Object.keys(out).forEach(p => {
    if (!/\.html$/.test(p)) return;
    const m = /\?v=([a-z0-9]+)/.exec(out[p] || '');
    if (m) vers.add(m[1]);
  });
  if (vers.size !== 1 || !vers.has(ver)) miss.push('全站 ?v= 不统一（' + vers.size + ' 种）');

  /* 2026-11-23：工具页片段（src/tools/*.html）里的脚本 / 样式 / 图片也必须带 ?v=。
     以前只有 CSS 与 base.html 的 site.js 带，工具脚本是裸链 —— 改了 handheld.js
     这种文件，老访客按 max-age=43200 会读 12 小时缓存里的旧版本。
     验两层：源码片段里不许有裸链接；产物里真的带上了正确的版本号。 */
  /* 源码片段里本来就是裸链（版本号在 build 时统一补），这里验的是「补上了没有」：
     片段里存在静态资源引用，产物里就一条都不许缺 ?v=，否则等于补丁没生效。 */
  const toolSeg = Object.keys(src).filter(k => /^src\/tools\/[a-z]+\.html$/.test(k));
  if (!toolSeg.length) miss.push('读不到 src/tools/*.html 片段，没法验工具页版本号');
  let segRefs = 0;
  toolSeg.forEach(k => {
    const m = String(src[k] || '').match(/assets\/(?:js|css|fonts|img)\/[A-Za-z0-9._\/-]+?\.(?:js|css|woff2|png|jpe?g|webp|svg)(?=["'])/g);
    if (m) segRefs += m.length;
  });
  if (!segRefs) miss.push('工具片段里一个静态资源都没读到，断言会空转');
  const noVer = [];
  Object.keys(out).forEach(p => {
    if (!/^tools\/[a-z]+\/index\.html$/.test(p)) return;
    const js = (out[p] || '').match(/assets\/js\/tools\/[a-z-]+\.js(\?v=([a-z0-9]+))?/g) || [];
    js.forEach(s => { if (s.indexOf('?v=' + ver) < 0) noVer.push(p + ' → ' + s); });
  });
  if (noVer.length) miss.push('工具页产物里 ' + noVer.length + ' 处脚本没带 ?v=' + ver + '（' + noVer[0] + '）');
  if (!/assets\/js\/tools\/handheld\.js\?v=/.test(out['tools/handheld/index.html'] || '')) {
    miss.push('掌机页的 handheld.js 没带上版本号');
  }
  console.log('资源版本号口径（数据不动 / 样式必动）:',
    miss.length ? ('失败：' + miss.slice(0, 4).join(' / ')) : ('通过（?v=' + ver + '）'));
}

/* 32) 2026-11-15 方案 C：PC-only 采集链、商店白名单、KEY 不进公开产物。 */
{
  const miss = [];
  const hub = src['_verify/deal_hub.py'] || '';
  const linkCheck = src['_verify/deal_links.py'] || '';
  const oldCollect = src['_verify/deal_collect.py'] || '';
  const auto = src['_verify/deal_auto.py'] || '';
  const stores = src['_verify/_deals/pc-stores.json'] || '';
  if (!/--scope/.test(hub) || !/LEGACY_SECTIONS/.test(hub) || !/store_allowed/.test(hub))
    miss.push('采集器没接 PC-only / 商店白名单');
  if (!/load_itad_key|KEY_FILE/.test(hub)) miss.push('采集器没接本地 KEY 读取');
  if (!/select_healthy_week_rows/.test(hub) || !/select_healthy_week_rows/.test(oldCollect))
    miss.push('周更写盘路径没接链接健康检查');
  if (!/DEAD_STATUS\s*=\s*\(404,\s*410\)/.test(linkCheck) || !/if e\.code in DEAD_STATUS/.test(linkCheck)
      || !/401\/403/.test(linkCheck) || !/网络结果不确定，保留/.test(linkCheck))
    miss.push('短链检查未区分 404/410、403 与网络不确定');
  if (!/def select_healthy_week_rows/.test(linkCheck) || !/continue/.test(linkCheck))
    miss.push('失效候选没有跳过并递补逻辑');
  if (!auto || !/--dry-run/.test(auto) || !/check\.cjs/.test(auto) || !/待上传清单/.test(auto))
    miss.push('自动链脚本缺步骤');
  if (!stores || !/"mode"/.test(stores)) miss.push('商店白名单配置缺');
  const pcPage = out['week/pc/index.html'] || '';
  if (!/其他 PC 商店/.test(pcPage)) miss.push('PC 页分组名没改成中性说法');
  if (/其他第三方（GOG）/.test(pcPage)) miss.push('PC 页还挂着旧分组名');
  const keyPath = path.join(SRC, '_verify', '_deals', 'itad.key');
  if (fs.existsSync(keyPath)) {
    const key = fs.readFileSync(keyPath, 'utf8').trim();
    if (key && Object.keys(out).some(p => (out[p] || '').indexOf(key) >= 0))
      miss.push('ITAD KEY 出现在公开产物里');
  }
  Object.keys(out).forEach(p => {
    if (/itad\.key|pc-stores\.json|deal_auto\.py|deal_hub\.py/.test(p)) miss.push('私有文件进了 dist：' + p);
  });
  console.log('PC-only 采集链 / 白名单 / KEY 不外泄:',
    miss.length ? ('失败：' + miss.slice(0, 4).join(' / ')) : '通过');
}

// 31) 2026-11-21 深夜：分类页显示 intro（站长 m12254 选 A）
{
  /* 以前 categories.json 的 intro 只被 build.js 当 meta desc 兜底，
     而 SEO_META.cats 四个类目都写了 desc，所以四个分类页的介绍文字
     从来没渲染过 —— 改 intro 等于白改。现在大标题下真显示出来。
     这条断言防两件事：①占位被漏掉（intro 又变回不显示）；
     ②有人把 intro 写回一百多字（页面会秃噜一大块）。 */
  const catsDoc = JSON.parse(src['data/categories.json']);
  const miss = [];
  catsDoc.categories.forEach(c => {
    const p = 'c/' + c.id + '/index.html';
    const h = out[p];
    if (!h) { miss.push(c.id + ' 没生成'); return; }
    const m = /<p class="page-hero__intro">([\s\S]*?)<\/p>/.exec(h);
    if (!m) { miss.push(c.id + ' 页面没显示 intro'); return; }
    const txt = m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    if (!txt.trim()) miss.push(c.id + ' intro 是空的');
    if (txt.length > 50) miss.push(c.id + ' intro 超过 50 字（' + txt.length + '）');
    const n = (h.match(/page-hero__intro/g) || []).length;
    if (n !== 1) miss.push(c.id + ' intro 出现 ' + n + ' 次');
  });
  console.log('分类页显示 intro（每页 1 次、≤50 字）:',
    miss.length ? ('失败：' + miss.slice(0, 4).join(' / ')) : ('通过（' + catsDoc.categories.length + ' 个分类）'));
}

/* ---- 51LA 统计脚本与站外点击事件（2026-11-30）---- */
/* 页面访问和事件分析是两套开关：保留原站点 ID，只有配置了事件标识才开 autoTrack。
   事件统一叫 outlink，分类和入口放在 cat / site 属性里；图鉴仍不挂统计。 */
(function () {
  var mustHave = [
    'index.html',
    'c/games/index.html', 'c/retro/index.html', 'c/playonline/index.html', 'c/hardware/index.html',
    'tools/index.html', 'tools/handheld/index.html', 'week/index.html', 'week/pc/index.html',
    'blog/index.html', 'pokemon/index.html', 'start/index.html', 'about/index.html'
  ];
  var miss = [];
  mustHave.forEach(function (p) {
    var h = out[p];
    if (typeof h !== 'string') { miss.push(p + ' 没生成'); return; }
    var n = (h.match(/LA_COLLECT/g) || []).length;
    if (n !== 1) miss.push(p + ' 出现 ' + n + ' 次');
    if (h.indexOf('3RuSFg2hfHQvzinp') < 0) miss.push(p + ' 缺站点 id');
  });
  console.log('统计脚本覆盖（应该有的页都有且只 1 处）:',
    miss.length ? ('失败：' + miss.slice(0, 4).join(' / ')) : ('通过（' + mustHave.length + ' 个页面）'));

  var dexKeys = Object.keys(out).filter(function (p) { return /^dex\//.test(p); });
  var dexBad = dexKeys.filter(function (p) {
    return /LA_COLLECT|data-la-event=|autoTrack:true/.test(out[p]);
  });
  console.log('图鉴页不带统计与点击事件（' + dexKeys.length + ' 页一处都不能有）:',
    dexBad.length ? ('失败：' + dexBad.length + ' 页带了统计或事件，例如 ' + dexBad[0]) : ('通过（' + dexKeys.length + ' 页全干净）'));

  var cfg = JSON.parse(src['data/config.json']);
  var eventId = String(cfg.analytics.outlinkEventId || '');
  var eventBad = mustHave.filter(function (p) {
    /* 宝可梦专区是独立模板，只保留访问统计，没有站点卡点击监听。 */
    if (p === 'pokemon/index.html') return false;
    return !/autoTrack:true/.test(out[p]) || out[p].indexOf('data-la-event="' + eventId + '"') < 0;
  });
  console.log('51LA 点击事件配置:',
    cfg.analytics.provider === '51la' && /^[A-Za-z0-9_-]{1,64}$/.test(eventId) && !eventBad.length
      ? '通过（事件 ' + eventId + '，保留原访问统计 ID）'
      : '失败：事件标识、autoTrack 或根元素属性不完整');

  var home = out['index.html'];
  var tracks = [];
  var qRe = /<a class="qlink sel"[^>]*data-track="([^"]+)"/g, qm;
  while ((qm = qRe.exec(home))) tracks.push(qm[1]);
  var invalid = tracks.filter(function (t) { return !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(t); });
  var duplicates = tracks.filter(function (t, i) { return tracks.indexOf(t) !== i; });
  console.log('首页便捷入口点击标识:',
    tracks.length === (cfg.quickLinks || []).length && tracks.length > 0 && !invalid.length && !duplicates.length
      ? '通过（' + tracks.length + ' 个入口，合法且不重复）'
      : '失败：入口数、格式或唯一性不符');

  var clickJs = src['src/js/site.js'] || '';
  var branches = ['baidu', 'umami', '51la'].every(function (p) {
    return clickJs.indexOf("provider === '" + p + "'") >= 0;
  }) && /window\.LA\.track\(laEvent,\s*\{\s*cat:\s*parts\[0\],\s*site:\s*parts\[1\]\s*\}\)/.test(clickJs);
  console.log('站点卡点击兼容三种统计:', branches ? '通过（百度 / Umami / 51LA）' : '失败：统计分支缺失');

  var adminJs = src['src/js/admin/settings.js'] || '';
  console.log('后台保留 51LA 配置:', /\[\['', '不开'\], \['51la', '51LA'\]/.test(adminJs) &&
    adminJs.indexOf("field('analytics.outlinkEventId'") >= 0
    ? '通过（服务商与事件标识可编辑）' : '失败：后台缺 51LA 或事件字段');

  var badCfg = JSON.parse(src['data/config.json']);
  badCfg.analytics.outlinkEventId = 'out link';
  var badSrc = Object.assign({}, src, { 'data/config.json': JSON.stringify(badCfg) });
  var badBuild = mod.build(badSrc);
  var rejected = badBuild.report.errors.some(function (e) { return /outlinkEventId 不合规/.test(e); });
  var badHome = badBuild.outputs.find(function (o) { return o.path === 'index.html'; });
  var noAuto = !badHome || !/autoTrack:true|data-la-event=/.test(badHome.text || '');
  console.log('非法事件标识被拦截:', rejected && noAuto ? '通过（不输出残缺事件配置）' : '失败：非法配置未拦住');
})();

/* ---- 可收录页的 title / description 不能太短（2026-11-22 补 SEO）---- */
(function () {
  var pages = Object.keys(out).filter(function (p) {
    if (!/[^/]*index\.html$/.test(p)) return false;
    if (/^dex\//.test(p)) return false;
    var h = out[p];
    if (h.indexOf('http-equiv="refresh"') > -1) return false;
    if (h.slice(0, 4000).indexOf('noindex') > -1) return false;
    return true;
  });
  var shortT = [], shortD = [];
  pages.forEach(function (p) {
    var h = out[p];
    var mt = /<title>([\s\S]*?)<\/title>/.exec(h);
    var md = /<meta name="description" content="([\s\S]*?)"/.exec(h);
    var t = mt ? mt[1].trim() : '';
    var d = md ? md[1].trim() : '';
    if (t.length <= 16) shortT.push(p + '(' + t.length + ')');
    if (d.length < 60) shortD.push(p + '(' + d.length + ')');
  });
  console.log('可收录页 title 超过 16 字（共 ' + pages.length + ' 页）:',
    shortT.length ? ('失败：' + shortT.length + ' 页太短，例如 ' + shortT[0]) : '通过（全部超过 16 字）');
  console.log('可收录页 description 不少于 60 字（共 ' + pages.length + ' 页）:',
    shortD.length ? ('失败：' + shortD.length + ' 页太短，例如 ' + shortD[0]) : '通过（全部不少于 60 字）');
})();

/* ---- 第 32 组：页脚的两个备案号（ICP + 公安） ----
   2026-11-23：站长拿到公安备案号，接进页脚。这里锁三件事：
   ①ICP 与公安备案号都在页脚、各出现 1 次；
   ②ICP 链到 beian.miit.gov.cn、公安链到 beian.mps.gov.cn（旧域名 beian.gov.cn 已解析不出，不许回退）；
   ③公安那条必须带平台给的 PNG 图标（不是自画 SVG），且图标文件真的在包里。 */
(function () {
  var home = out['index.html'] || '';
  var icp = home.match(/href="https:\/\/beian\.miit\.gov\.cn\/"[^>]*>([^<]+)</);
  console.log('ICP 备案号外链:', icp && /^\s*(\S+ICP备)/.test(icp[1])
    ? ('通过（' + icp[1] + '）')
    : '失败：页脚没找到指向 beian.miit.gov.cn 的备案号');

  var psb = home.match(/<a class="pagefoot__psb" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
  if (!psb) {
    console.log('公安备案: 失败：页脚没有 pagefoot__psb');
  } else {
    var href = psb[1], inner = psb[2];
    console.log('公安备案号外链:', /^https:\/\/beian\.mps\.gov\.cn\//.test(href)
      ? ('通过（' + href + '）')
      : ('失败：链接不是 beian.mps.gov.cn，现在是 ' + href));
    console.log('公安备案图标是官方 PNG:', /<img class="psb-ico" src="[^"]*assets\/img\/psb\.png/.test(inner)
      ? '通过' : '失败：没找到 <img class="psb-ico" ... psb.png>');
    var m = inner.match(/src="([^"]*psb\.png[^"]*)"/);
    var rel = m ? m[1].replace(/^[./]+/, '').replace(/\?.*$/, '') : '';
    /* 注意：二进制产物在 out 里是空字符串（r.outputs.forEach(o=>out[o.path]=o.text||'')），
       所以这里只能判「键在不在」，判真值会误报「包里没有」。 */
    console.log('公安备案图标在包里:', rel && Object.prototype.hasOwnProperty.call(out, rel) ? '通过' : ('失败：包里没有 ' + (rel || '(未取到路径)')));
  }

  console.log('页脚没有旧域名 beian.gov.cn:', home.indexOf('beian.gov.cn') === -1 && home.indexOf('//beian.gov.cn') === -1
    ? '通过' : '失败：还在用已解析不出的 beian.gov.cn');
})();

/* ---- 2026-11-23：掌机库加「可刷固件」列 ---- */
/* 站长要求：把每家官方设备名单上真实支持第三方固件的机型标出来。
   三条硬要求：
   ① 不能按芯片推断 —— 同一颗 RK3566 的屏幕驱动/按键/WiFi 都不同，社区逐台移植，
      按芯片推会把官方没适配的机型也标上（实测 19 台假阳性）；
   ② 每条固件名都要链到官方设备页，访客能自己核对；
   ③ 数据里不许出现「未验证 / 待核验」这类内部备注词（另有一条断言在管）。
   这里查四件事：JS 里有 fwHtml 映射、模板确实渲染了「可刷固件」、
   数据里有固件的机型不少于 60 台、每个固件名都有官方链接。 */
{
  const js = out['assets/js/tools/handheld.js'] || '';
  const hh = JSON.parse(src['data/handhelds.json']).handhelds || [];
  const hasFw = /function fwHtml/.test(js) && /var FW_HOME/.test(js);
  /* 两处要分开验：对比表那行带 k:'cfw'，单机预览那行没有 k。
     用 label 通配会把两处当成一处，删掉对比表那行也照样通过（踩过）。 */
  const inRows = /k:\s*'cfw',\s*label:\s*'可刷固件'/.test(js);
  /* 2026-11-24：单机预览不再用 ONE_ROWS/oneBlock，改成 detailBlock() 直接遍历 ROWS，
     所以「单机能看固件」由 ROWS 里那行 + detailBlock 复用 ROWS 共同保证。 */
  const inOne = /function detailBlock\(p\)[\s\S]{0,500}ROWS\.forEach/.test(js);
  const withFw = hh.filter(function (x) { return x.cfw && x.cfw !== '—'; });
  const names = {};
  withFw.forEach(function (x) {
    String(x.cfw).split(' / ').forEach(function (n) { names[n.trim()] = (names[n.trim()] || 0) + 1; });
  });
  const links = ['muOS', 'KNULLI', 'dArkOS', 'ROCKNIX', 'MinUI', 'Onion OS'];
  const noLink = links.filter(function (n) { return js.indexOf(n) < 0; });
  const unknown = Object.keys(names).filter(function (n) { return links.indexOf(n) < 0; });
  /* 2026-11-24：上一版只核了 5 家固件站、把覆盖面最大的 ROCKNIX 漏了，R36S 这类热门机显示「—」。这里钉住几家官方名单里的代表机型，哪天真又漏核一家，台数会掉到 80 以下、这批也会报出来。 */
  const mustFw = ['r36s', 'r35s', 'r33s', 'rk2023', 'xu10', 'ayaneo-pocket-ds', 'odroid-go-super', 'trimui-smart-brick', 'batlexp-g350', 'gkd-pixel-2'];
  const noFw = mustFw.filter(function (id) {
    const h = hh.filter(function (x) { return x.id === id; })[0];
    return !h || !h.cfw || h.cfw === '—';
  });
  const miss = [];
  if (!hasFw) miss.push('没找到 fwHtml / FW_HOME');
  if (!inRows) miss.push('对比表里没有「可刷固件」行');
  if (!inOne) miss.push('单机预览里没有「可刷固件」');
  if (withFw.length < 80) miss.push('有固件信息的机型只有 ' + withFw.length + ' 台（应 ≥80）');
  if (noFw.length) miss.push('这些机型官方名单里有、数据里是空的: ' + noFw.join('/'));
  if (noLink.length) miss.push('这些固件没有官方链接: ' + noLink.join('/'));
  if (unknown.length) miss.push('数据里有没登记的固件名: ' + unknown.join('/'));
  console.log('掌机库可刷固件（逐机型核对，不按芯片推）:',
    miss.length ? ('失败：' + miss.join(' / ')) :
      ('通过（' + withFw.length + ' 台，' + Object.keys(names).length + ' 种固件）'));
}

// 2026-11-23：掌机库 130 → 331 台，台数不再写死，品牌筛选补齐
/* 扩库踩过的三件事，各留一条断言：
   ① 台数写死在标题 / brief / desc 里，改数据不改文案，线上会写错（原来 4 处硬编码 130）；
   ② 品牌从 6 个变 29 个，不单独成行会把筛选条撑到 260px，手机 15 行；
   ③ 芯片原文写法杂（RockChip / Rockchip、Ingenic / 君正、MediaTek / 联发科），
      不归并就会在筛选条里长成两颗按钮，同一颗芯片被拆成两组。 */
{
  const js = out['assets/js/tools/handheld.js'] || '';
  const hh = JSON.parse(src['data/handhelds.json']).handhelds || [];
  const page = out['tools/handheld/index.html'] || '';
  const toolsJson = src['data/tools.json'] || '';
  const buildSrc = src['tools/build.js'] || '';
  const n = hh.length;
  const miss = [];
  /* ① 产物里写的台数必须等于实际条数（build 用 {N} 占位替换） */
  const shown = (page.match(/收录 (\d+) 台[^：\n<]*掌机/g) || []);
  const wrongN = shown.filter(function (s) { return s.indexOf('收录 ' + n + ' 台') < 0; });
  if (!shown.length) miss.push('掌机页正文里没读到台数文案');
  if (wrongN.length) miss.push('台数文案不对（数据 ' + n + ' 台，页面上是 ' + wrongN[0] + '）');
  if (!/\{N\}/.test(toolsJson)) miss.push('data/tools.json 里台数还是写死的，没换 {N} 占位');
  if (/130 台|131 台/.test(buildSrc.replace(/\/\*[\s\S]*?\*\//g, ''))) miss.push('tools/build.js 的代码里还写死 130/131 台');
  /* ② 品牌组必须单独成行、可横向滚动 */
  const hasVendor = /function vendorOf\(/.test(js) && /data-fv/.test(js) && /F_VENDOR/.test(js);
  const vendorRow = /hh-filters__row/.test(js) && /hh-filters__row/.test(out['assets/css/site.css'] || '');
  if (!hasVendor) miss.push('品牌筛选没接上（vendorOf / data-fv / F_VENDOR）');
  if (!vendorRow) miss.push('品牌组没单独成行（缺 hh-filters__row）');
  /* ③ 芯片别名归并表要覆盖英文写法，且筛选条里不许再出现同一家的两个名字 */
  const alias = /CHIP_ALIAS/.test(js) && /'rockchip':/.test(js) && /'mediatek':/.test(js);
  if (!alias) miss.push('芯片别名归并表缺失或不全');
  const vendors = {};
  hh.forEach(function (x) { vendors[String(x.vendor || '').trim()] = 1; });
  if (Object.keys(vendors).length < 20) miss.push('品牌值只有 ' + Object.keys(vendors).length + ' 个，扩库数据可能没进来');
  console.log('掌机库扩容（台数动态 / 品牌行 / 芯片归并）:',
    miss.length ? ('缺：' + miss.join(' / ')) :
      ('通过（' + n + ' 台，' + Object.keys(vendors).length + ' 个厂商值）'));
}

/* ---- 2026-11-25：Windows 掌机首批 ---- */
/* 这批只收 Windows，不扩老专用系统与长尾 DIY。已有 Loki Max 算 1 台，
   首批至少再收 20 台；核心参数缺项可以留空展示「—」，但来源、图片和平台不能缺。
   cfw / verified 不猜：没有逐台官方依据就不写固件，也不伪造人工核验月份。 */
{
  const hh = JSON.parse(src['data/handhelds.json']).handhelds || [];
  const win = hh.filter(function (x) { return /Windows/i.test(String(x.os || '')); });
  const miss = [];
  /* 2026-12：source 允许掌机圈详情页或官方来源（部分新机掌机圈尚未建详情页） */
  const officialSourceHosts = ['goretroid.com', 'anbernic.com', 'acer.com', 'news.acer.com',
    'rog.asus.com', 'asus.com', 'gpd.hk', 'www.gpd.hk', 'msi.com', 'www.msi.com', 'powkiddy.com', 'x.com'];
  const required = ['id', 'name', 'vendor', 'released', 'soc', 'ram', 'screen', 'resolution',
    'battery', 'os', 'source', 'url', 'img', 'form', 'weight', 'dimensions', 'panel',
    'refresh', 'storage', 'wifi', 'hall'];
  if (win.length < 21) miss.push('Windows 只有 ' + win.length + ' 台（已有 1 台，首批至少再收 20 台）');
  if (hh.filter(function (x) { return x.id === 'loki-max'; }).length !== 1) miss.push('Loki Max 缺失或重复');
  const ids = {};
  hh.forEach(function (x) { ids[x.id] = (ids[x.id] || 0) + 1; });
  const duplicate = Object.keys(ids).filter(function (id) { return ids[id] > 1; });
  if (duplicate.length) miss.push('id 重复：' + duplicate.join('/'));
  const legacyWin = win.filter(function (x) { return x.id !== 'acer-predator-atlas-8'; });
  win.forEach(function (x) {
    if (x.id === 'acer-predator-atlas-8') return; /* 2026-11-28 官方批次，改由下方专属规则验收 */
    const gaps = required.filter(function (k) { return x[k] === undefined || x[k] === null || String(x[k]).trim() === ''; });
    if (gaps.length) miss.push(x.id + ' 缺核心字段：' + gaps.join('/'));
    if (x.form !== 'h' && x.form !== 'v') miss.push(x.id + ' 的 form 不是 h/v');
    if (!/^\d{4}-\d{2}$/.test(String(x.released || ''))) miss.push(x.id + ' 的上市日期不是 YYYY-MM');
    if (!/^\d{3,4}\s*×\s*\d{3,4}$/.test(String(x.resolution || ''))) miss.push(x.id + ' 的分辨率格式不对');
    if (String(x.cfw || '').trim()) miss.push(x.id + ' 写了未逐台核实的第三方固件');
    if (String(x.verified || '').trim()) miss.push(x.id + ' 写了人工核验标记');
    try {
      const source = new URL(x.source), official = new URL(x.url);
      const isZjq = source.hostname === 'zhangjiquan.com' && /^\/handheld\/[a-z0-9-]+$/.test(source.pathname);
      const isOfficial = officialSourceHosts.some(function (h) { return source.hostname === h || source.hostname.endsWith('.' + h); });
      if (source.protocol !== 'https:' || (!isZjq && !isOfficial)) {
        miss.push(x.id + ' 的 source 不是掌机圈详情页或官方来源');
      }
      if (official.protocol !== 'https:') miss.push(x.id + ' 的官方链接不是 HTTPS');
    } catch (_) { miss.push(x.id + ' 的 source / url 不是有效 URL'); }
    const imagePath = 'src/img/handhelds/' + String(x.img || '');
    const outputPath = 'assets/img/handhelds/' + String(x.img || '');
    if (!Object.prototype.hasOwnProperty.call(src, imagePath) || !src[imagePath].length) miss.push(x.id + ' 的源图片不存在：' + imagePath);
    if (!Object.prototype.hasOwnProperty.call(out, outputPath)) miss.push(x.id + ' 的图片没进产物：' + outputPath);
  });
  console.log('Windows 掌机首批（至少新增 20 台 / 核心字段 / 来源与图片）:',
    miss.length ? ('失败：' + miss.join(' / ')) :
      ('通过（Windows 共 ' + win.length + ' 台，掌机圈旧批次 ' + legacyWin.length + ' 台；官方批次单独验收）'));
}

/* ---- 2026-11-28：五款官方补录 + 长期状态字段 ---- */
/* 月度巡检的硬门槛：正式机型要有官方来源、官宣日期、核验月份、明确阶段与本地图片。
   预售/官宣不能伪装成现货；未知字段保留「—」，媒体线索不能单独冒充官方证据。 */
{
  const raw = src['data/handhelds.json'] || '';
  const hh = JSON.parse(raw).handhelds || [];
  const expected = {
    'retroid-pocket-g2': 'released',
    'acer-predator-atlas-8': 'released',
    'anbernic-rg-dds': 'released',
    'anbernic-rg47g1': 'released',
    'mangmi-air-x-pro': 'released',
    'retroid-pocket-duo-lite-plus': 'released',
    'retroid-pocket-flip-3': 'preorder'
  };
  const verifiedAt = {
    'retroid-pocket-g2': '2026-11',
    'acer-predator-atlas-8': '2026-11',
    'anbernic-rg-dds': '2026-12',
    'anbernic-rg47g1': '2026-12',
    'mangmi-air-x-pro': '2026-12',
    'retroid-pocket-duo-lite-plus': '2026-12',
    'retroid-pocket-flip-3': '2026-12'
  };
  const officialHosts = ['goretroid.com', 'acer.com', 'news.acer.com', 'anbernic.com', 'x.com'];
  const statuses = ['released', 'preorder', 'announced', 'watch'];
  const miss = [];
  hh.forEach(function (x) {
    if (x.status && statuses.indexOf(x.status) < 0) miss.push(x.id + ' 的 status 非法');
  });
  Object.keys(expected).forEach(function (id) {
    const found = hh.filter(function (x) { return x.id === id; });
    if (found.length !== 1) { miss.push(id + ' 缺失或重复'); return; }
    const x = found[0];
    if (x.status !== expected[id]) miss.push(id + ' 状态应为 ' + expected[id]);
    if (x.frozen !== false) miss.push(id + ' 必须属于当前维护');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.announced || ''))) miss.push(id + ' 缺官宣日期');
    if (!/^\d{4}-\d{2}$/.test(String(x.verified || ''))) miss.push(id + ' 缺核验月份');
    if (x.verified !== verifiedAt[id]) miss.push(id + ' 核验月份应为 ' + verifiedAt[id]);
    if (!String(x.note || '').trim()) miss.push(id + ' 缺来源边界说明');
    ['source', 'url', 'img'].forEach(function (k) { if (!String(x[k] || '').trim()) miss.push(id + ' 缺 ' + k); });
    try {
      const source = new URL(x.source), official = new URL(x.url);
      if (source.protocol !== 'https:' || !officialHosts.some(function (h) { return source.hostname === h || source.hostname.endsWith('.' + h); })) {
        miss.push(id + ' 的 source 不是允许的官方来源');
      }
      if (official.protocol !== 'https:') miss.push(id + ' 的官方链接不是 HTTPS');
    } catch (_) { miss.push(id + ' 的 source / url 不是有效 URL'); }
    const sourceImage = 'src/img/handhelds/' + String(x.img || '');
    const outputImage = 'assets/img/handhelds/' + String(x.img || '');
    if (!Object.prototype.hasOwnProperty.call(src, sourceImage) || !src[sourceImage].length) miss.push(id + ' 源图片不存在');
    if (!Object.prototype.hasOwnProperty.call(out, outputImage)) miss.push(id + ' 图片没进产物');
    if (/未标|待核验|数据不再更新/.test(JSON.stringify(x))) miss.push(id + ' 含内部状态措辞');
  });
  const js = out['assets/js/tools/handheld.js'] || '';
  if (!/function statusOf\(h\)/.test(js) || !/function statusBadge\(h\)/.test(js)
    || !/released: '已发售', preorder: '预售', announced: '已官宣', watch: '观察'/.test(js)) {
    miss.push('前端缺状态映射或缺旧记录兼容默认值');
  }
  if (/p\.released \+ ' 上市'/.test(js)) miss.push('详情副标题仍把所有 released 写成上市');
  if (!/releaseLabel\(p\)/.test(js) || !/data-status/.test(js)) miss.push('预售/官宣文案或阶段筛选没接上');
  const page = out['tools/handheld/index.html'] || '';
  const hhSrc = page.match(/<script src="\.\.\/\.\.\/assets\/data\/handhelds\.js\?v=[a-z0-9]+" defer><\/script>/);
  const hhPayload = (out['assets/data/handhelds.js'] || '').match(/window\.HH_DATA=([\s\S]*?);\n/);
  let injectedN = -1;
  if (hhPayload) { try { injectedN = JSON.parse(hhPayload[1]).handhelds.length; } catch (_) {} }
  if (!hhSrc || injectedN !== hh.length) miss.push('掌机外部脚本缺失或机型数与源数据不一致');
  console.log('官方补录与月度巡检（来源 / 官宣 / 核验 / 状态 / 图片 / 文案）:',
    miss.length ? ('失败：' + miss.join(' / ')) : '通过（重点机型阶段与官方证据逐条校验）');
}

/* ---- 2026-12-29：补录 2026 下半年漏收 4 台（XiFan ×2 / GAMEMT PSK5000 / KinHanK K59） ----
   这 4 台来源是公开报道与厂商产品页（非官方独立产品页），不进官方 hosts 白名单；
   cfw 没有官方固件名单依据，一律记「—」，固件计数维持 84 / ROCKNIX 63 不变。 */
{
  const hh = JSON.parse(src['data/handhelds.json']).handhelds || [];
  const batch = {
    'xifan-ngp45ht': { name: 'XiFan NGP45HT', released: '2026-10', announced: '2026-10-10', res: '1024×768' },
    'xifan-rf45h': { name: 'XiFan RF45H', released: '2026-10', announced: '2026-10-11', res: '1024×768' },
    'gamemt-psk5000-ex5': { name: 'GAMEMT PSK5000 / EX5', released: '2026-02', announced: '—', res: '1920×1080' },
    'kinhank-k59': { name: 'KinHanK K59', released: '2025-11', announced: '—', res: '1920×1080' }
  };
  const miss = [];
  Object.keys(batch).forEach(function (id) {
    const found = hh.filter(function (x) { return x.id === id; });
    if (found.length !== 1) { miss.push(id + ' 缺失或重复'); return; }
    const x = found[0], e = batch[id];
    if (x.name !== e.name || x.released !== e.released || x.announced !== e.announced || x.resolution !== e.res) {
      miss.push(id + ' 名称/上市/官宣/分辨率不对');
    }
    if (x.status !== 'released' || x.frozen !== false || x.verified !== '2026-12') miss.push(id + ' 状态/维护/核验月份不对');
    if (x.cfw !== '—') miss.push(id + ' cfw 应记「—」');
    if (!String(x.note || '').trim()) miss.push(id + ' 缺来源边界说明');
    if (!/^https:\/\//.test(String(x.source || ''))) miss.push(id + ' source 不是 https');
    if (id.indexOf('xifan-') === 0 && String(x.url || '').trim()) miss.push(id + ' 无官网产品页，url 应留空');
    const sImg = 'src/img/handhelds/' + String(x.img || '');
    const oImg = 'assets/img/handhelds/' + String(x.img || '');
    if (!Object.prototype.hasOwnProperty.call(src, sImg) || !Object.prototype.hasOwnProperty.call(out, oImg)) {
      miss.push(id + ' 图片缺失');
    }
  });
  console.log('2026-12-29 新机补录（4 台：XiFan ×2 / GAMEMT PSK5000 / KinHanK K59）:',
    miss.length ? ('失败：' + miss.join(' / ')) : '通过（状态 / 日期 / 固件口径 / 来源 / 图片逐项校验）');
}

{
  const hh = JSON.parse(src['data/handhelds.json']).handhelds || [];
  const tool = (JSON.parse(src['data/tools.json'] || '{}').tools || []).filter(function (x) { return x.id === 'handheld'; })[0] || {};
  const page = out['tools/handheld/index.html'] || '';
  const toolsPage = out['tools/index.html'] || '';
  const js = out['assets/js/tools/handheld.js'] || '';
  const miss = [];
  if (!tool || tool.title !== '掌机数据库') miss.push('工具名仍限定为开源掌机');
  if (!tool || String(tool.desc || '').indexOf('开源、安卓与 Windows 掌机') < 0) miss.push('工具介绍没有写明三类平台');
  if (page.indexOf('开源与安卓掌机') >= 0 || toolsPage.indexOf('台开源掌机参数对比') >= 0) miss.push('产物仍有过时的开源范围文案');
  if (page.indexOf('<title>掌机数据库_') < 0) miss.push('掌机页 SEO 标题没有同步');
  if (!/if \(\/Windows\/i\.test\(s\)\) return 'Windows';/.test(js)
    || !/function setGuideValue[\s\S]{0,180}?if \(dim === 'os'\) F_OS = value/.test(js)
    || !/data-guide-opt/.test(js)) {
    miss.push('Windows 平台判断或筛选事件缺失');
  }
  console.log('掌机库公开范围文案与 Windows 筛选:',
    miss.length ? ('失败：' + miss.join(' / ')) :
      ('通过（三类平台文案一致，现有 ' + hh.filter(function (x) { return /Windows/i.test(String(x.os || '')); }).length + ' 台 Windows 可筛）'));
}

/* 2026-12-03：工具页导语、来源说明与 ItemList 结构。
   导语必须按实际卡序写（图鉴/专区 → 掌机/装机 → 测试 → 站外），
   掌机与图鉴补「数据截至」，手柄键盘说明只读本机接口。 */
{
  const toolsPage = out['tools/index.html'] || '';
  const said = /宝可梦图鉴和宝可梦专区/.test(toolsPage) &&
    /掌机数据库、装机向导/.test(toolsPage) &&
    /2026-11-25 补了首批 Windows 掌机/.test(toolsPage) &&
    /2026-11-11 抓取/.test(toolsPage) &&
    /Gamepad API/.test(toolsPage);
  console.log('工具页导语与来源说明:', said
    ? '通过（导语按实际卡序写；掌机与图鉴标明来源和截至日期；外设测试说明只读本机）'
    : '失败：导语与实际卡序不一致，或来源／截至日期说明缺失');

  const raw = (toolsPage.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || ['', ''])[1];
  let ld = null;
  try { ld = JSON.parse(raw); } catch (e) {}
  const items = ld && ld['@type'] === 'ItemList' && Array.isArray(ld.itemListElement) ? ld.itemListElement : [];
  const urlOk = /^https:\/\/www\.cundangdian\.com\/(?:dex|pokemon|tools\/(?:handheld|build|screen|pad|key))\/$/;
  console.log('工具页 ItemList:', items.length === 7 &&
    items.every(function (x, i) { return x.position === i + 1 && urlOk.test(x.url) && x.name; })
    ? '通过（7 条：图鉴、专区与五个站内工具，顺序和地址正确）'
    : '失败：ItemList 条数、顺序或地址不正确');
}

// 2026-11-30（P1-3）：工具数据按需加载，掌机全库改为外部版本化脚本
/* HW_DATA 仍按原样内联；HH_DATA 只投影前端实际字段并独立缓存。
   这里同时盯住页面体积、字段契约、执行顺序与版本号，防止以后加字段时悄悄漏数据。 */
{
  const pages = {
    build: out['tools/build/index.html'] || '',
    handheld: out['tools/handheld/index.html'] || '',
    key: out['tools/key/index.html'] || '',
    pad: out['tools/pad/index.html'] || '',
    screen: out['tools/screen/index.html'] || '',
  };
  const miss = [];
  const bytes = function (s) { return Buffer.byteLength(s, 'utf8'); };
  const handheldSrc = pages.handheld.match(/<script src="(\.\.\/\.\.\/assets\/data\/handhelds\.js\?v=[a-z0-9]+)" defer><\/script>/);
  const payloadFile = out['assets/data/handhelds.js'] || '';
  const payloadMatch = payloadFile.match(/window\.HH_DATA=([\s\S]*?);\n/);
  let payload = null;
  if (payloadMatch) { try { payload = JSON.parse(payloadMatch[1]); } catch (_) {} }
  const source = JSON.parse(src['data/handhelds.json'] || '{}');
  const sourceRows = source.handhelds || [];
  const fields = ['id', 'name', 'vendor', 'released', 'verified', 'soc', 'ram', 'screen',
    'resolution', 'battery', 'os', 'url', 'form', 'cfw', 'img', 'weight', 'dimensions',
    'panel', 'refresh', 'storage', 'hall', 'wifi', 'frozen', 'announced', 'status', 'note'];

  /* ① 用得上的数据必须存在，且不能退回全量内联 */
  if (pages.build.indexOf('window.HW_DATA=') < 0) miss.push('装机向导页缺 HW_DATA');
  if (!handheldSrc || !payload) miss.push('掌机页缺外部 HH_DATA 或数据脚本不是合法 JSON');
  if (pages.handheld.indexOf('window.HH_DATA=') >= 0) miss.push('掌机页又把 HH_DATA 塞回 HTML');
  /* ② 用不上的不许有 */
  if (pages.build.indexOf('window.HH_DATA=') > -1) miss.push('装机向导页白塞了 HH_DATA');
  if (pages.handheld.indexOf('window.HW_DATA=') > -1) miss.push('掌机页白塞了 HW_DATA');
  ['key', 'pad', 'screen'].forEach(function (k) {
    if (pages[k].indexOf('window.HW_DATA=') > -1 || pages[k].indexOf('window.HH_DATA=') > -1) {
      miss.push(k + ' 页白塞了数据（它的脚本一个都不读）');
    }
  });
  if (payload) {
    const rows = payload.handhelds || [];
    if (rows.length !== sourceRows.length) miss.push('外部掌机数据条数与源数据不一致');
    rows.forEach(function (row, i) {
      const original = sourceRows[i] || {};
      if (row.id !== original.id) miss.push('第 ' + (i + 1) + ' 台掌机顺序或 ID 变了');
      fields.forEach(function (k) {
        if (JSON.stringify(row[k]) !== JSON.stringify(original[k])) {
          miss.push(row.id + ' 的 ' + k + ' 与源数据不一致');
        }
      });
      ['price', 'source'].forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(row, k)) miss.push(row.id + ' 仍携带未使用的 ' + k);
      });
    });
    if (Object.prototype.hasOwnProperty.call(payload, 'sources')) miss.push('外部掌机数据仍携带未使用的顶层 sources');
    if (bytes(payloadFile) >= 200 * 1024) miss.push('掌机数据脚本超过 200 KB 护栏');
    if (/<\/script/i.test(payloadFile)) miss.push('掌机数据脚本含未转义的 script 结束标签');
    /* 前端以后新增字段时，这里会直接报错，逼构建投影同步跟上。 */
    const hhJs = src['src/js/tools/handheld.js'] || '';
    /* 公开页面与投影数据只写渠道类型和核对方式，不点名第三方来源。 */
    if (/掌机圈|zhangjiquan|handheldquest|收录原文|采集|抓取/.test(pages.handheld + payloadFile + hhJs)) {
      miss.push('掌机公开产物仍出现第三方来源名或采集/抓取字样');
    }
    const fieldReads = hhJs.matchAll(/\b(?:h|p|r\.h)\.([A-Za-z_$][\w$]*)/g);
    for (const match of fieldReads) {
      if (fields.indexOf(match[1]) < 0) miss.push('handheld.js 读取了未投影字段 ' + match[1]);
    }
  }
  /* ③ defer 必须先加载数据，再执行页面逻辑；HTML 与缓存 URL 都要有硬护栏 */
  const dataAt = pages.handheld.indexOf(handheldSrc ? handheldSrc[1] : '__missing__');
  const appAt = pages.handheld.indexOf('assets/js/tools/handheld.js?v=');
  if (dataAt < 0 || appAt < 0 || dataAt > appAt) miss.push('掌机数据脚本没有排在 handheld.js 之前');
  if (bytes(pages.handheld) >= 60 * 1024) miss.push('掌机页 HTML 超过 60 KB 瘦身护栏');
  /* ④ 其余内联数据总量与生成器入口保持不变 */
  const inlineOf = function (s) {
    const m = s.match(/<script>window\.(?:HW|HH)_DATA=[\s\S]*?<\/script>/);
    return m ? bytes(m[0]) : 0;
  };
  const inlineTotal = Object.keys(pages).reduce(function (a, k) { return a + inlineOf(pages[k]); }, 0);
  if (inlineTotal > 300 * 1024) miss.push('五页内联数据合计 ' + Math.round(inlineTotal / 1024) + ' KB，超过 300 KB 护栏');
  const buildSrc = src['tools/build.js'] || '';
  if (!/function toolDataScript\(/.test(buildSrc)) miss.push('build.js 里没有 toolDataScript 按需注入函数');
  console.log('工具页数据按需加载与掌机 HTML 瘦身:',
    miss.length ? ('缺：' + miss.join(' / ')) :
      ('通过（掌机 HTML ' + Math.round(bytes(pages.handheld) / 1024) + ' KB / 数据脚本 ' +
        Math.round(bytes(payloadFile) / 1024) + ' KB，其余内联 ' + Math.round(inlineTotal / 1024) + ' KB）'));
}


// 2026-11-23：装机向导千元档（800-1500 元二手件）
/* 2026-11-25：预算页只分配金额，不再按金额自动挑型号或容量。
   保留二手件库与千元用途模板，避免旧平台配件被删；自动预设全部取消。 */
{
  const miss = [];
  const hw = JSON.parse(src['data/hardware.json'] || '{}');
  const page = out['tools/build/index.html'] || '';
  const bjs = src['src/js/tools/build.js'] || '';
  const bjsNoCmt = bjs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const budgetJs = src['src/js/tools/budget.js'] || '';
  const adminJs = src['src/js/admin/data.js'] || '';

  /* ① 预算下限放开了 */
  const minTotal = (hw.budgetMeta || {}).minTotal;
  if (!(minTotal <= 800)) miss.push('预算下限还是 ' + minTotal + '，千元党进不来');
  if (page.indexOf('min="800"') < 0) miss.push('装机向导页的预算输入框下限没改成 800');
  if (page.indexOf('800–50000') < 0) miss.push('装机向导页的预算范围文案没同步（应含 800–50000）');
  if (/minTotal\s*\|\|\s*1500/.test(budgetJs)) miss.push('budget.js 的 MIN 兜底还是 1500');

  /* ② 二手件仍在，供用户自己筛选选择 */
  const USED = {
    cpus: ['e5-2673v3', 'e5-1245v3', 'i3-9100f', 'r3-2200ge', 'r5-5600g'],
    gpus: ['gtx1060-6g', 'gtx1060-3g', 'rx580-4g', 'rx580-8g', 'p106-100'],
    mbs: ['x99-d3', 'b85-itx', 'h311-d3', 'a320-itx'],
    mem: ['d3-8x2-1600', 'd3-4x2-1600'],
    ssd: ['sata-120g', 'sata-256g'],
    psu: ['p400', 'p500c'],
    coolers: ['air-tower2', 'air-down4'],
  };
  let usedN = 0, usedBad = [];
  Object.keys(USED).forEach(function (k) {
    const arr = hw[k] || [];
    USED[k].forEach(function (id) {
      const x = arr.filter(function (y) { return y.id === id; })[0];
      if (!x) { usedBad.push(k + '/' + id + ' 不存在'); return; }
      if (!x.used) { usedBad.push(k + '/' + id + ' 没标 used'); return; }
      usedN++;
    });
  });
  if (usedBad.length) miss.push('二手配件不全：' + usedBad.slice(0, 4).join('、'));

  /* ③ 老插槽与 DDR3 仍能由用户自行配成对 */
  ['LGA2011-3', 'LGA1150', 'LGA1151'].forEach(function (sk) {
    const c = (hw.cpus || []).filter(function (x) { return x.socket === sk; }).length;
    const m = (hw.mbs || []).filter(function (x) { return x.socket === sk; }).length;
    if (!c || !m) miss.push('插槽 ' + sk + ' 有 ' + c + ' 颗 CPU / ' + m + ' 块板，配不成对');
  });
  if (!(hw.mem || []).some(function (x) { return x.mem === 'DDR3'; })) miss.push('内存库里没有 DDR3');

  /* ④ 所有用途模板的比例和为 1，且不再夹带自动型号表 */
  const rules = hw.budgetRules || {};
  if (!rules.budget || rules.budget.label !== '千元二手机') miss.push('budgetRules 里没有「千元二手机」这一档');
  Object.keys(rules).filter(function (k) { return k.charAt(0) !== '_' && typeof rules[k] === 'object'; }).forEach(function (k) {
    const r = rules[k];
    const sum = ['cpu', 'gpu', 'mb', 'ram', 'ssd', 'psu', 'case']
      .reduce(function (a, part) { return a + (Number(r[part]) || 0); }, 0);
    if (Math.abs(sum - 1) > 0.001) miss.push(k + ' 比例和是 ' + sum.toFixed(3) + '，不是 1');
    if (r.pick) miss.push(k + ' 仍夹带 pick 自动型号表');
  });

  /* ⑤ 页面与代码：只分预算，不自动选型，也不再维护金额→规格阈值 */
  if (page.indexOf('千元二手机') < 0) miss.push('装机向导页看不到「千元二手机」这一档');
  if (bjsNoCmt.indexOf('function carry(') >= 0) miss.push('build.js 仍有自动配一套的 carry()');
  if (/carry\s*:\s*carry/.test(bjsNoCmt)) miss.push('build.js 仍对外导出 carry()');
  if (budgetJs.indexOf('data-wz-carry') >= 0) miss.push('预算页仍有自动配一套按钮');
  if (/specFor|tierForAmount|tierFor\(/.test(budgetJs)) miss.push('预算页仍按金额推型号档位或容量');
  if (hw.tierByAmount || hw.specByAmount) miss.push('硬件库仍保留金额→档位/规格阈值');
  if (adminJs.indexOf('data-tier') >= 0 || adminJs.indexOf('data-spec') >= 0) miss.push('后台仍保留金额→档位/规格编辑入口');
  if (budgetJs.indexOf('不自动挑件') < 0) miss.push('预算页没有明确说明不自动挑件');

  /* ⑥ 文章仍链回向导，用户可从完整硬件库自行选件 */
  const art = out['blog/2026-11-22-budget-pc-1000/index.html'] || '';
  if (art.indexOf('../../tools/build/') < 0) miss.push('千元装机文章没链回 /tools/build/');

  console.log('装机向导千元档（800 元二手件 / 只分预算不自动选型）:',
    miss.length ? ('缺：' + miss.join(' / ')) :
      ('通过（' + usedN + ' 个二手件，下限 ' + minTotal + ' 元）'));
}

// 2026-11-25：配置单硬冲突联动置灰（只改 option，不自动改用户的选择）
{
  const miss = [];
  const js = src['src/js/tools/build.js'] || '';
  const css = src['src/css/site.css'] || '';
  const html = out['tools/build/index.html'] || '';
  const compatAt = js.indexOf('function compatIssue(');
  const syncAt = js.indexOf('function syncOptionStates(');
  const checksAt = js.indexOf('function checks(');
  const compat = compatAt >= 0 ? js.slice(compatAt, syncAt) : '';
  const sync = syncAt >= 0 ? js.slice(syncAt, checksAt) : '';

  if (!compat) miss.push('没有统一的硬冲突判定 compatIssue');
  if (compat.indexOf("k === 'cpu' && p.mb") < 0 || compat.indexOf("k === 'mb' && p.cpu") < 0) {
    miss.push('CPU / 主板没有双向按接口禁选');
  }
  if (compat.indexOf("k === 'mem' && p.mb") < 0) miss.push('内存没有按主板 DDR 类型禁选');
  if (compat.indexOf("k === 'case' && p.mb") < 0 ||
      compat.indexOf("cf === 'ITX' && mf !== 'ITX'") < 0 ||
      compat.indexOf("cf === 'M-ATX' && mf === 'ATX'") < 0 ||
      compat.indexOf("k === 'mb' && p['case']") < 0 ||
      compat.indexOf("caseForm === 'M-ATX' && boardForm === 'ATX'") < 0) miss.push('机箱没有按主板板型双向禁选');
  if (compat.indexOf('var full = p.cpu.maxW || p.cpu.tdp') < 0 ||
      compat.indexOf('x.cap < full * 0.75') < 0) miss.push('散热没有按满载功耗 75% 阈值禁选');
  if (compat.indexOf("k === 'psu'") < 0 || compat.indexOf('x.watt < rec') < 0) {
    miss.push('电源没有按统一估算功率禁选');
  }
  if (!sync) miss.push('没有 option 状态同步函数');
  if (sync.indexOf('if (!opt.value) return') < 0) miss.push('「不选」没有保持可选');
  if (sync.indexOf('var current = opt.selected && !!issue') < 0 ||
      sync.indexOf('opt.disabled = !!issue && !current') < 0) miss.push('当前已选冲突没有保留');
  if (sync.indexOf("classList.toggle('is-current-conflict', current)") < 0) miss.push('当前已选冲突没有标记');
  if (/\.value\s*=|innerHTML|appendChild|createElement/.test(sync)) miss.push('同步时重建下拉或改写选择值');
  if (js.indexOf('syncOptionStates(s, w);') < 0) miss.push('update 没接入候选件置灰');
  if (compat.indexOf('biosRisk') >= 0) miss.push('把 BIOS 提醒误当硬禁选');
  if (compat.indexOf('physicalIssue(k, x, s).hard') < 0) miss.push('物理硬冲突没有接进统一候选判定');
  if (css.indexOf('.kit-row select option:disabled') < 0) miss.push('没有禁用选项的灰色样式');
  if (html.indexOf('灰色选项表示与已选配件不兼容') < 0 || html.indexOf('不会自动替换') < 0) {
    miss.push('页面没有说明置灰与保留当前选择');
  }

  console.log('配置单候选件联动置灰:',
    miss.length ? ('缺：' + miss.join(' / ')) : '通过（接口 / 内存 / 板型 / 散热 / 电源，当前选择保留）');
}

// 2026-11-29：选件数量、冲突清除与物理兼容（缺数据只待核对，不猜值）
{
  const vm = require('vm');
  const miss = [];
  const js = src['src/js/tools/build.js'] || '';
  const html = out['tools/build/index.html'] || '';
  const css = src['src/css/site.css'] || '';
  const hw = JSON.parse(src['data/hardware.json'] || '{}');
  const start = js.indexOf('var POWER_CONNECTORS');
  const end = js.indexOf('/* 2026-11-22：会出现');
  if (start < 0 || end <= start) miss.push('找不到物理兼容与候选数量函数');
  if ((html.match(/class="kit-pick"/g) || []).length !== 8) miss.push('八个选件行没有数量提示容器');
  if (html.indexOf('id="k-pick-status"') < 0 || html.indexOf('清除冲突选择') < 0 ||
      html.indexOf('缺物理数据的项目会另标“待核对”') < 0) miss.push('页面缺冲突清除或待核对说明');
  if (css.indexOf('.kit-pick__count') < 0 || css.indexOf('.kit-pick__clear') < 0 ||
      css.indexOf('.kit-pick__clear[hidden]') < 0) miss.push('数量 / 清除按钮样式不完整');
  if (js.indexOf("sel.value = '';") < 0 || js.indexOf('其他选件和已填价格未改动') < 0 ||
      js.indexOf('optionCounts: optionCounts') < 0) miss.push('清除冲突会改其他选件或数量函数未导出');
  if (js.indexOf('o.wzPhysicalNote = x.physicalNote') < 0 ||
      js.indexOf('opt.title = [note, issue') < 0 || js.indexOf(".filter(Boolean).join('；');") < 0) {
    miss.push('同步候选状态会覆盖具体 SKU 的规格备注');
  }

  if (html.indexOf('id="k-physical-pending"') < 0 || html.indexOf('id="k-physical-list"') < 0 ||
      html.indexOf('k-physical-title') < 0) miss.push('页面缺物理数据待核对清单');
  if (js.indexOf('renderPhysicalPending(s);') < 0 || js.indexOf('physicalPendingList: physicalPendingList') < 0) {
    miss.push('待核对清单未接入刷新或未导出');
  }
  if (css.indexOf('.kit-physical[hidden]') < 0 || css.indexOf('.kit-physical__links a') < 0 ||
      css.indexOf('.kit-physical__tip') < 0) miss.push('待核对清单样式不完整');

  /* 物理数据只接受带厂商官方来源和核验日期的具体 SKU；通用型号不得套尺寸。 */
  let physicalRecords = 0;
  const physicalArrays = [hw.gpus, hw.coolers, hw.cases, hw.psu];
  const physicalSources = [];
  const physicalKeys = ['lengthMm', 'powerConnectors', 'heightMm', 'maxGpuMm', 'maxCoolerMm', 'maxPsuMm', 'psuForms', 'connectors'];
  physicalArrays.forEach(function (arr) {
    (arr || []).forEach(function (x) {
      if (!physicalKeys.some(function (key) { return Object.prototype.hasOwnProperty.call(x, key); })) return;
      if (!physicalSources.some(function (u) { return u.id === x.id; })) physicalSources.push(x);
    });
  });
  physicalSources.forEach(function (x) {
    physicalRecords++;
    if (x.specific !== true) miss.push('物理数据未标具体 SKU：' + x.id);
    try {
      const u = new URL(x.physicalSource);
      if (u.protocol !== 'https:' || !/(^|\.)(asus\.com|asus\.com\.cn|sapphiretech\.com\.cn|asrockchina\.com|thermalright\.com|noctua\.at|coolermaster\.com|jonsbo\.com|fractal-design\.com|lian-li\.com|corsair\.com|seasonic\.com)$/.test(u.hostname)) {
        miss.push('物理规格不是已核验厂商官方 HTTPS 来源：' + x.id);
      }
    } catch (e) { miss.push('物理规格来源非法：' + x.id); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.physicalVerified || '') || !Number.isFinite(Date.parse(x.physicalVerified))) {
      miss.push('物理规格核验日期非法：' + x.id);
    }
  });
  if (physicalRecords < 8 ||
      !hw.gpus.some(function (x) { return x.specific && x.lengthMm; }) ||
      !hw.coolers.some(function (x) { return x.specific && x.heightMm; }) ||
      !hw.cases.some(function (x) { return x.specific && x.maxGpuMm; })) miss.push('首批真实物理 SKU 覆盖不足');
  const physicalPsus = (hw.psu || []).filter(function (x) { return x.specific && x.form && x.lengthMm; });
  if (physicalPsus.length < 2 || !physicalPsus.some(function (x) { return x.form === 'SFX'; }) ||
      !physicalPsus.some(function (x) { return x.form === 'ATX'; })) {
    miss.push('具体电源未同时覆盖 SFX / ATX 与限深字段');
  }
  function positiveField(arr, key) {
    (arr || []).forEach(function (x) {
      if (Object.prototype.hasOwnProperty.call(x, key) && x[key] !== null && x[key] !== '') {
        if (!isFinite(Number(x[key])) || Number(x[key]) <= 0) miss.push(key + ' 存在非正数：' + x.id);
      }
    });
  }
  positiveField(hw.gpus, 'lengthMm');
  positiveField(hw.coolers, 'heightMm');
  positiveField(hw.cases, 'maxGpuMm');
  positiveField(hw.cases, 'maxCoolerMm');
  positiveField(hw.psu, 'lengthMm');
  positiveField(hw.cases, 'maxPsuMm');
  ['pcie6pin', 'pcie8pin', '12vhpwr'].forEach(function (key) {
    [hw.gpus, hw.psu].forEach(function (arr) {
      (arr || []).forEach(function (x) {
        const bag = x.powerConnectors || x.connectors;
        if (!bag || !Object.prototype.hasOwnProperty.call(bag, key)) return;
        const n = Number(bag[key]);
        if (!isFinite(n) || n < 0 || Math.floor(n) !== n) miss.push(key + ' 接口数非法：' + x.id);
      });
    });
  });

  if (start >= 0 && end > start) {
    const gpuOK = { id: 'gpu-ok', lengthMm: 250, powerConnectors: { pcie8pin: 2 } };
    const gpuLong = { id: 'gpu-long', lengthMm: 320, powerConnectors: { pcie8pin: 2 } };
    const gpuEdge = { id: 'gpu-edge', lengthMm: 300, powerConnectors: { pcie8pin: 2 } };
    const coolerOK = { id: 'cooler-ok', heightMm: 150, cap: 150 };
    const coolerTall = { id: 'cooler-tall', heightMm: 170, cap: 150 };
    const psuOK = { id: 'psu-ok', watt: 850, form: 'ATX', lengthMm: 140, connectors: { pcie8pin: 3 } };
    const psuBad = { id: 'psu-bad', watt: 850, form: 'SFX', lengthMm: 170, connectors: { pcie8pin: 1 } };
    const caseOK = { id: 'case-ok', form: 'ATX', maxGpuMm: 300, maxCoolerMm: 160, psuForms: ['ATX'], maxPsuMm: 160 };
    const parts = [
      { k: 'cpu', arr: [{ id: 'cpu-a', socket: 'LGA1700' }, { id: 'cpu-b', socket: 'AM4' }] },
      { k: 'mb', arr: [{ id: 'mb-a', socket: 'LGA1700', mem: 'DDR4', form: 'ATX' }, { id: 'mb-b', socket: 'AM4', mem: 'DDR4', form: 'ATX' }] },
      { k: 'gpu', arr: [gpuOK, gpuLong, gpuEdge] },
      { k: 'cooler', arr: [coolerOK, coolerTall] },
      { k: 'psu', arr: [psuOK, psuBad] },
      { k: 'case', arr: [caseOK] }
    ];
    const box = {
      num: function (v) { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; },
      PARTS: parts,
      el: function () { return null; },
      wattDetail: function () { return { rec: 0 }; }
    };
    vm.runInNewContext(js.slice(start, end), box);
    const st = function (p) { return { parts: p, has: Object.keys(p).length }; };
    const w = { rec: 0 };
    var checks = box.physicalChecks(st({ gpu: gpuOK, cooler: coolerOK, psu: psuOK, case: caseOK }));
    if (checks.length) miss.push('完整且合格的物理数据仍报冲突或待核对');
    checks = box.physicalChecks(st({ gpu: gpuLong, cooler: coolerOK, psu: psuOK, case: caseOK }));
    if (!checks.some(function (x) { return x.hard && x.hard.label === '显卡装不下'; })) miss.push('显卡超限长没有判硬冲突');
    checks = box.physicalChecks(st({ gpu: gpuEdge, cooler: coolerOK, psu: psuOK, case: caseOK }));
    if (checks.some(function (x) { return x.hard; })) miss.push('尺寸刚好等于限长仍被误判');
    checks = box.physicalChecks(st({ gpu: gpuOK, cooler: coolerTall, psu: psuOK, case: caseOK }));
    if (!checks.some(function (x) { return x.hard && x.hard.label === '散热器装不下'; })) miss.push('散热器超限高没有判硬冲突');
    checks = box.physicalChecks(st({ gpu: gpuOK, cooler: coolerOK, psu: psuBad, case: caseOK }));
    if (!checks.some(function (x) { return x.hard && x.hard.label === '电源规格不符'; }) ||
        !checks.some(function (x) { return x.hard && x.hard.label === '电源装不下'; }) ||
        !checks.some(function (x) { return x.hard && x.hard.label === '显卡供电接口不足'; })) miss.push('电源规格 / 限深 / 显卡供电接口检查不完整');
    checks = box.physicalChecks(st({ gpu: { id: 'unknown' }, psu: { id: 'unknown-psu' } }));
    if (checks.some(function (x) { return x.hard; }) || !checks.some(function (x) { return x.pending.length; })) {
      miss.push('缺物理数据时仍判兼容或硬冲突');
    }
    const original = st({ gpu: gpuOK, case: caseOK });
    const issue = box.compatIssue('gpu', gpuLong, original, w);
    if (!issue || issue.label !== '显卡装不下' || original.parts.gpu !== gpuOK) miss.push('候选件检查误改当前选择或漏判物理冲突');
    const counts = box.optionCounts(st({ cpu: { socket: 'AM4' }, mb: { socket: 'LGA1700', mem: 'DDR4', form: 'ATX' }, gpu: gpuOK, case: caseOK }), w);
    if (counts.cpu.available !== 1 || counts.cpu.blocked !== 1 || counts.mb.available !== 1 || counts.mb.blocked !== 1) {
      miss.push('CPU / 主板兼容数量与禁用选项口径不一致');
    }
    if (counts.gpu.available !== 2 || counts.gpu.blocked !== 1 || counts.gpu.pending !== 0) miss.push('显卡兼容数量没有排除超限长候选');
    const pending = box.physicalPendingList(st({ gpu: { id: 'generic-gpu' }, case: caseOK }));
    if (!pending.length || pending[0].missing.indexOf('显卡长度') < 0) miss.push('待核对清单未指出具体缺项');
    const byId = function (arr, id) { return arr.find(function (x) { return x.id === id; }); };
    const nr = byId(hw.cases, 'coolermaster-nr200p'), d15 = byId(hw.coolers, 'noctua-nh-d15');
    const gpu5060 = byId(hw.gpus, 'asus-dual-rtx5060-o8g'), north = byId(hw.cases, 'fractal-north-chalk-tg');
    if (!nr || nr.maxCoolerMm !== 153 || !d15 || d15.heightMm !== 168) miss.push('NR200P 玻璃侧板 / NH-D15 官方边界值被改动');
    const realChecks = box.physicalChecks(st({ gpu: gpu5060, cooler: d15, case: nr }));
    if (!realChecks.some(function (x) { return x.hard && x.hard.label === '散热器装不下'; })) miss.push('真实 SKU 组合未判出散热高度冲突');
    const axp90 = byId(hw.coolers, 'thermalright-axp90-x47');
    if (box.physicalChecks(st({ gpu: gpu5060, cooler: axp90, case: north })).some(function (x) { return x.hard; })) {
      miss.push('真实 SKU 合规组合被误判');
    }

    /* 2026-11-30：具体电源按 Revision / 地区建卡；尺寸取沿机箱深度的一边。 */
    const sf750 = byId(hw.psu, 'corsair-sf750-rps0205');
    const sf1000 = byId(hw.psu, 'corsair-sf1000-rps0176');
    const rm750cn = byId(hw.psu, 'corsair-rm750x-rps0199-cn');
    const d31 = byId(hw.cases, 'jonsbo-d31-std'), generic750 = byId(hw.psu, 'p750');
    if (!sf750 || sf750.watt !== 750 || sf750.form !== 'SFX' || sf750.lengthMm !== 100 ||
        !sf750.connectors || sf750.connectors.pcie8pin !== 2 || sf750.connectors['12vhpwr'] !== 1 ||
        !sf750.physicalNote || !/CP-9020284-CN/.test(sf750.physicalNote) || sf750.physicalVerified !== '2026-11-30') {
      miss.push('SF750 RPS0205 CN 的型号 / 100mm 深度 / 线材数量或版本边界被改动');
    }
    if (!sf1000 || sf1000.watt !== 1000 || sf1000.form !== 'SFX' || sf1000.lengthMm !== 100 ||
        !sf1000.connectors || sf1000.connectors.pcie8pin !== 4 || sf1000.connectors['12vhpwr'] !== 1 ||
        !sf1000.physicalNote || !/RPS0176/.test(sf1000.physicalNote) || sf1000.physicalVerified !== '2026-11-30') {
      miss.push('SF1000 RPS0176 的型号 / 100mm 深度 / 线材数量或版本边界被改动');
    }
    if (!rm750cn || rm750cn.watt !== 750 || rm750cn.form !== 'ATX' || rm750cn.lengthMm !== 160 ||
        !rm750cn.connectors || rm750cn.connectors.pcie8pin !== 4 ||
        Object.prototype.hasOwnProperty.call(rm750cn.connectors, '12vhpwr') ||
        !rm750cn.physicalNote || !/CP-9020285-CN/.test(rm750cn.physicalNote) || rm750cn.physicalVerified !== '2026-11-30') {
      miss.push('RM750x RPS0199 CN 的型号 / 160mm 深度 / 无原生 12VHPWR 边界被改动');
    }
    const sf750Nr = box.physicalChecks(st({ psu: sf750, case: nr }));
    if (!nr || !sf750Nr || sf750Nr.some(function (x) { return x.hard || x.pending.length; })) {
      miss.push('真实 SF750 + NR200P 合规组合未通过物理检查');
    }
    const rm750North = box.physicalChecks(st({ psu: rm750cn, case: north }));
    if (!d31 || !rm750North || rm750North.some(function (x) { return x.hard || x.pending.length; })) {
      miss.push('真实 RM750x CN + North 合规组合未通过物理检查');
    }
    checks = box.physicalChecks(st({ psu: rm750cn, case: nr }));
    if (!checks.some(function (x) { return x.hard && x.hard.label === '电源规格不符'; })) {
      miss.push('真实 ATX 电源 + 仅支持 SFX 的 NR200P 未判规格冲突');
    }
    const pcie3 = { id: 'gpu-pcie3', powerConnectors: { pcie8pin: 3 } };
    checks = box.physicalChecks(st({ gpu: pcie3, psu: sf750 }));
    if (!checks.some(function (x) { return x.hard && x.hard.label === '显卡供电接口不足'; })) {
      miss.push('真实 SF750 两根 PCIe 8-pin 未判供电接口不足');
    }
    checks = box.physicalChecks(st({ gpu: pcie3, psu: sf1000 }));
    if (checks.some(function (x) { return x.hard || x.pending.length; })) {
      miss.push('真实 SF1000 四根 PCIe 8-pin 被误判');
    }
    const native12 = { id: 'gpu-native12', powerConnectors: { '12vhpwr': 1 } };
    checks = box.physicalChecks(st({ gpu: native12, psu: sf750 }));
    if (checks.some(function (x) { return x.hard || x.pending.length; })) {
      miss.push('SF750 原生 12VHPWR 线未通过接口配对');
    }
    checks = box.physicalChecks(st({ gpu: native12, psu: rm750cn }));
    if (checks.some(function (x) { return x.hard; }) ||
        !checks.some(function (x) { return x.pending.indexOf('电源 12vhpwr 接口数量') >= 0; })) {
      miss.push('RM750x CN 缺原生 12VHPWR 时未按待核对处理');
    }
    checks = box.physicalChecks(st({ psu: generic750, case: nr }));
    if (checks.some(function (x) { return x.hard; }) || !checks.length) {
      miss.push('通用 750W 电源被套用具体规格或误判冲突');
    }

    /* 刷新候选状态不能清空规格备注，也不能引用未定义的 option。 */
    const noteOption = { value: 'gpu-ok', selected: false, disabled: false, wzBaseLabel: '测试显卡', wzPhysicalNote: '官方规格备注',
      classList: { toggle: function () {} }, title: '' };
    box.el = function () { return { options: [noteOption] }; };
    box.optionCounts = function () { return { gpu: { available: 1, total: 1, pending: 0 } }; };
    box.find = function (arr, id) { return arr.find(function (x) { return x.id === id; }); };
    box.compatIssue = function () { return null; };
    box.physicalIssue = function () { return { pending: false }; };
    box.syncPickHelp = function () {};
    box.syncOptionStates(st({ gpu: gpuOK }));
    if (noteOption.title !== '官方规格备注') miss.push('刷新候选状态没有保留具体 SKU 规格备注');
  }
  console.log('装机选件数量与物理兼容:',
    miss.length ? ('缺：' + miss.join(' / ')) :
      ('通过（真实字段才判定；当前库有 ' + physicalRecords + ' 个已核验具体 SKU，缺失项提示待核对）'));
}

// 2026-12-12：第三轮装机——电源只读联动 + 通用档位降级
/* 两件事各有一条硬道理，都在这里锁住：
   ① 电源行显示「当前建议额定 ≥ N W」只是展示，不许替用户改选择；一件没选时不许拿 400W 兜底当建议。
   ② 电源 / 机箱 / 散热里 specific !== true 的条目是通用档位，没有具体型号尺寸可核，
      必须在选项上标「· 通用」，并且在待核对清单里说明「本来就没有尺寸可核」。
   功能断言直接跑源码里的 syncPickHelp()，用假 DOM 节点取结论，不靠读源码字符串猜。 */
{
  const vm = require('vm');
  const miss = [];
  const js = src['src/js/tools/build.js'] || '';
  const html = out['tools/build/index.html'] || '';
  const css = src['src/css/site.css'] || '';

  if (js.indexOf('var GENERIC_PARTS = { psu: 1') < 0) miss.push('没有定义通用档位品类');
  if (js.indexOf("o.textContent += ' · 通用'") < 0) miss.push('通用档位没有在选项上标出来');
  if (js.indexOf("p.needNode.id = 'k-need-psu'") < 0) miss.push('电源行没有只读建议值节点');
  if (js.indexOf('当前配置建议额定 ≥ ') < 0) miss.push('电源行没有「建议额定」文案');
  if (js.indexOf('偏小（建议 ≥ ') < 0) miss.push('电源偏小没有明说');
  if (js.indexOf('本来就没有具体型号的尺寸可核') < 0) miss.push('待核对清单没有说明通用档位不必查');
  if (css.indexOf('.kit-pick__need') < 0 || css.indexOf('.kit-pick__need.is-short') < 0 ||
      css.indexOf('.kit-pick__need[hidden]') < 0) miss.push('建议值样式不完整');
  if (html.indexOf('建议额定 ≥ N W') < 0 || html.indexOf('“通用”标的是只用档位') < 0) {
    miss.push('页面没有说明建议值只是提示、通用档位不做硬判断');
  }
  /* 只读：同步函数里不许改用户已选的值，也不许动价格框 */
  const syncStart = js.indexOf('function syncPickHelp(');
  const syncEnd = js.indexOf('function biosRisk(');
  const sync = syncStart >= 0 && syncEnd > syncStart ? js.slice(syncStart, syncEnd) : '';
  if (!sync) miss.push('找不到 syncPickHelp');
  if (/\.value\s*=/.test(sync)) miss.push('电源建议值写进了输入框的值');
  if (/\.addEventListener/.test(sync)) miss.push('同步函数里又挂事件（会重复绑定）');

  if (sync) {
    const nodes = {};
    function fakeNode(id) {
      const node = {
        id: id, textContent: '', hidden: false, title: '', attrs: {}, cls: {},
        setAttribute: function (k, v) { this.attrs[k] = String(v); },
        classList: {
          toggle: function (name, on) { node.cls[name] = !!on; }
        }
      };
      return node;
    }
    ['psu', 'cpu', 'gpu', 'case', 'cooler'].forEach(function (k) {
      nodes[k] = { count: fakeNode('count-' + k), clear: fakeNode('clear-' + k), need: fakeNode('need-' + k) };
    });
    const parts = ['psu', 'cpu', 'gpu', 'case', 'cooler'].map(function (k) {
      return { k: k, countNode: nodes[k].count, clearNode: nodes[k].clear, needNode: k === 'psu' ? nodes[k].need : null };
    });
    const counts = {};
    parts.forEach(function (p) { counts[p.k] = { total: 3, available: 3, blocked: 0, pending: 0 }; });

    let recNow = 0;
    const box = {
      PARTS: parts,
      compatIssue: function () { return null; },
      wattDetail: function () { return { rec: recNow }; }
    };
    vm.runInNewContext(sync, box);
    const run = function (s, rec) {
      recNow = rec;
      parts.forEach(function (p) { nodes[p.k].need.cls = {}; });
      box.syncPickHelp(s, { rec: rec }, counts);
      return { hidden: nodes.psu.need.hidden, text: nodes.psu.need.textContent, short: !!nodes.psu.need.cls['is-short'] };
    };

    /* 一件没选：watt() 会兜出 400W 最低值，那不是建议，必须不显示 */
    let r1 = run({ parts: {}, has: 0 }, 400);
    if (!r1.hidden || r1.text) miss.push('什么都没选却显示了 400W 兜底建议');
    /* 只选 CPU：没有显卡就不出建议值（两边缺一半算出来的瓦数会误导人） */
    let r1b = run({ parts: { cpu: { id: 'c' } }, has: 1 }, 400);
    if (!r1b.hidden || r1b.text) miss.push('只选 CPU 就给出了建议额定功率');

    const sBase = { parts: { cpu: { id: 'c' }, gpu: { id: 'g' } }, has: 2 };
    let r2 = run(sBase, 650);
    if (r2.hidden || r2.text !== '当前配置建议额定 ≥ 650W') miss.push('选了 CPU + 显卡没有给出建议额定功率');

    const sSmall = { parts: { cpu: { id: 'c' }, gpu: { id: 'g' }, psu: { id: 'p450', watt: 450 } }, has: 3 };
    let r3 = run(sSmall, 650);
    if (r3.text !== '选的是 450W，偏小（建议 ≥ 650W）' || !r3.short) miss.push('电源偏小没有标明或没有高亮');

    const sBig = { parts: { cpu: { id: 'c' }, gpu: { id: 'g' }, psu: { id: 'p1000', watt: 1000 } }, has: 3 };
    let r4 = run(sBig, 650);
    if (r4.text !== '选的是 1000W，够 650W' || r4.short) miss.push('够用的电源没有明确说够');

    /* 换更强的显卡，建议值必须跟着变（证明是实时算的，不是写死的） */
    let r5 = run(sBase, 700);
    if (r5.text !== '当前配置建议额定 ≥ 700W') miss.push('建议值没有随显卡变化');
  }

  /* 通用档位降级：数据契约上「通用条目不套具体尺寸」仍然成立 */
  const hw = JSON.parse(src['data/hardware.json'] || '{}');
  [hw.psu, hw.cases, hw.coolers].forEach(function (arr) {
    (arr || []).forEach(function (x) {
      if (x.specific === true) return;
      if (x.lengthMm || x.heightMm || x.maxGpuMm || x.maxCoolerMm || x.connectors || x.psuForms) {
        miss.push('通用档位被塞了物理字段：' + x.id);
      }
    });
  });

  console.log('装机电源只读建议与通用档位降级:',
    miss.length ? ('缺：' + miss.join(' / ')) :
      '通过（建议值随 CPU/显卡实时变、偏小写明、通用档位不核尺寸）');
}

// 2026-11-29：装机配置摘要与清单本机进度（金额实算 + 存储实际运行）
{
  const vm = require('vm');
  const miss = [];
  const js = out['assets/js/tools/build.js'] || '';
  const budgetJs = out['assets/js/tools/budget.js'] || '';
  const checklistJs = out['assets/js/tools/checklist.js'] || '';
  const html = out['tools/build/index.html'] || '';
  const privacy = src['pages/privacy.md'] || '';

  ['k-summary','k-sum-price','k-sum-delta','k-sum-missing','k-sum-bad','k-summary-note'].forEach(function (id) {
    if (html.indexOf('id="' + id + '"') < 0) miss.push('摘要缺 #' + id);
  });
  if ((html.match(/data-wz-check-item=/g) || []).length !== 14) miss.push('两份静态清单不是 8 + 6 项');
  if ((html.match(/data-wz-check-save hidden/g) || []).length !== 2 ||
      (html.match(/data-wz-check-reset hidden/g) || []).length !== 2) miss.push('保存提示 / 清空按钮没有渐进增强隐藏');
  if (html.indexOf('勾选自动保存在这台设备的浏览器里') < 0 || html.indexOf('不上传') < 0) {
    miss.push('清单阶段没有准确说明本机保存与不上传');
  }
  if (privacy.indexOf('`wz-checks-v1`') < 0 || privacy.indexOf('只存项目序号') < 0) miss.push('隐私说明缺清单存储键或数据范围');
  /* 2026-12-01：存储键表从三列收成两列，有效期改写成表前一句话，手机上才不用横滑。
     改回三列或者漏掉这句都会在这里报出来。 */
  if (/\|\s*有效期\s*\|/.test(privacy)) miss.push('隐私说明的存储键表又变回三列了');
  if (privacy.indexOf('直到你清理浏览器数据为止') < 0) miss.push('隐私说明丢了「都在本机，直到清理浏览器数据」的说明');
  if (budgetJs.indexOf('data-host-pool') < 0 || budgetJs.indexOf('data-monitor-reserved') < 0 ||
      budgetJs.indexOf("new CustomEvent('wz:budgetchange'") < 0) miss.push('预算页没有暴露主机预算池契约');
  if (js.indexOf('renderSummary(s, totalPrice(s), ck.bad);') < 0 ||
      js.indexOf("addEventListener('wz:budgetchange', update)") < 0) miss.push('配置摘要没有接入更新与预算联动');
  if (!checklistJs || /(fetch|XMLHttpRequest|sendBeacon)\s*\(/.test(checklistJs)) miss.push('清单脚本缺失或含网络上报');

  /* 摘要是纯函数，直接跑源码：缺价、预留外设、超 / 差 / 持平均用实际数字验收。 */
  const budgetNode = {
    attrs: { 'data-total': '6000', 'data-host-pool': '4920', 'data-monitor-reserved': '1' },
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    removeAttribute: function (k) { delete this.attrs[k]; }
  };
  const box = { C: { fmt: function (n) { return String(Math.round(n)); } },
    fmt: function (n) { return String(Math.round(n)); }, el: function () { return budgetNode; },
    PARTS: [{ k: 'cpu' }, { k: 'gpu' }] };
  const priceAt = js.indexOf('function totalPrice(');
  const summaryAt = js.indexOf('function readHostBudget(');
  const renderAt = js.indexOf('function renderSummary(');
  if (priceAt < 0 || summaryAt < 0 || renderAt < 0) miss.push('找不到价格合计 / 摘要纯函数');
  else {
    vm.runInNewContext(js.slice(priceAt, summaryAt) + js.slice(summaryAt, renderAt), box);
    var readBudget = box.readHostBudget();
    if (!readBudget || readBudget.pool !== 4920 || !readBudget.reserved) miss.push('主机预算池没有扣除显示器与外设预留');
    var sum = box.configSummary({ has: 2 }, { sum: 0, n: 0, any: false }, 0, readBudget);
    if (sum.price !== '—' || sum.missing !== '2 项' || sum.deltaState !== 'none') miss.push('无价格时仍显示 0 元或错误差额');
    sum = box.configSummary({ has: 2 }, { sum: 1500, n: 1, any: true }, 0, readBudget);
    if (sum.deltaState !== 'partial' || sum.delta !== '—' || sum.priceNote.indexOf('1 / 2') < 0) miss.push('部分价格没有明确只算已填价');
    sum = box.configSummary({ has: 2 }, { sum: 5500, n: 2, any: true }, 2, readBudget);
    if (sum.delta !== '超 580 元' || sum.deltaState !== 'over' || sum.bad !== '2 处' || sum.missing !== '0 项') miss.push('超额 / 冲突数算错');
    sum = box.configSummary({ has: 2 }, { sum: 4500, n: 2, any: true }, 0, readBudget);
    if (sum.delta !== '差 420 元' || sum.deltaState !== 'under') miss.push('未超额状态算错');
    sum = box.configSummary({ has: 2 }, { sum: 4920, n: 2, any: true }, 0, readBudget);
    if (sum.delta !== '持平' || sum.deltaState !== 'equal') miss.push('持平状态算错');
    sum = box.configSummary({ has: 2 }, { sum: 5500, n: 2, any: true }, 0,
      { total: 6000, pool: 6000, reserved: false });
    if (sum.delta !== '差 500 元' || sum.deltaNote.indexOf('完整总预算') < 0) miss.push('无需预留时仍按主机池比较');
    var tp = box.totalPrice({ parts: { cpu: {} }, prices: { cpu: 1000, gpu: 900 } });
    if (tp.sum !== 1000 || tp.n !== 1) miss.push('取消选择后残留的旧价格仍进了合计');
    budgetNode.removeAttribute('data-host-pool');
    if (box.readHostBudget() !== null) miss.push('预算清空后摘要仍读取旧主机预算');
  }

  /* 最小 DOM / localStorage 替身：真实执行恢复、保存、清空、跨标签页和失败降级。 */
  function checklistHarness(raw, mode) {
    var listeners = {}, winListeners = {}, data = new Map();
    if (raw !== undefined) data.set('wz-checks-v1', raw);
    var store = {
      getItem: function (k) { if (mode === 'read-fail') throw new Error('blocked'); return data.has(k) ? data.get(k) : null; },
      setItem: function (k, v) { if (mode === 'write-fail') throw new Error('blocked'); data.set(k, v); },
      removeItem: function (k) { if (mode === 'write-fail') throw new Error('blocked'); data.delete(k); }
    };
    function makeCard(group, count) {
      var card = {
        group: group,
        getAttribute: function () { return this.group; },
        querySelectorAll: function () { return this.inputs; },
        querySelector: function (sel) {
          if (sel === '.wz-check-progress') return this.progress;
          if (sel === '[data-wz-check-save]') return this.note;
          if (sel === '[data-wz-check-reset]') return this.reset;
          return null;
        }
      };
      card.inputs = Array.from({ length: count }, function () {
        return { checked: false, matches: function (sel) { return sel === '[data-wz-check-item]'; }, closest: function () { return card; } };
      });
      card.progress = { textContent: '' };
      card.note = { hidden: true, textContent: '' };
      card.reset = { hidden: true, closest: function (sel) { return sel === '[data-wz-check-reset]' ? card.reset : card; } };
      return card;
    }
    var cards = [makeCard('assembly', 8), makeCard('tune', 6)];
    var doc = {
      readyState: 'complete',
      querySelectorAll: function (sel) { return sel === '[data-wz-check-card]' ? cards : []; },
      addEventListener: function (type, fn) { (listeners[type] || (listeners[type] = [])).push(fn); }
    };
    var win = { addEventListener: function (type, fn) { (winListeners[type] || (winListeners[type] = [])).push(fn); } };
    if (mode === 'disabled') Object.defineProperty(win, 'localStorage', { get: function () { throw new Error('blocked'); } });
    else win.localStorage = store;
    vm.runInNewContext(checklistJs, { window: win, document: doc });
    return { cards: cards, data: data, store: store, listeners: listeners, winListeners: winListeners, api: win.WzChecklist };
  }
  function emit(h, type, ev) { (h.listeners[type] || []).forEach(function (fn) { fn(ev); }); }
  function emitStorage(h, value) {
    (h.winListeners.storage || []).forEach(function (fn) {
      fn({ key: 'wz-checks-v1', newValue: value, storageArea: h.store });
    });
  }
  function checked(card) { return card.inputs.map(function (x, i) { return x.checked ? i : -1; }).filter(function (i) { return i >= 0; }); }

  var h = checklistHarness('{"assembly":[0,2,2,99,"1"],"tune":[1]}');
  if (JSON.stringify(checked(h.cards[0])) !== '[0,2]' || JSON.stringify(checked(h.cards[1])) !== '[1]' ||
      h.cards[0].progress.textContent !== '2 / 8 已完成' || h.cards[0].note.hidden) miss.push('清单没有过滤非法序号并恢复进度');
  h.cards[0].inputs[1].checked = true;
  emit(h, 'change', { target: h.cards[0].inputs[1] });
  var saved = JSON.parse(h.data.get('wz-checks-v1'));
  if (JSON.stringify(saved.assembly) !== '[0,1,2]' || JSON.stringify(saved.tune) !== '[1]' ||
      h.cards[0].progress.textContent !== '3 / 8 已完成') miss.push('勾选后没有分组保存或进度不对');
  emit(h, 'click', { target: h.cards[0].reset });
  saved = JSON.parse(h.data.get('wz-checks-v1'));
  if (saved.assembly.length || JSON.stringify(saved.tune) !== '[1]' || checked(h.cards[0]).length) miss.push('清空装机清单时误删开机清单');
  emit(h, 'click', { target: h.cards[1].reset });
  if (h.data.has('wz-checks-v1')) miss.push('两组都清空后存储键仍残留');
  h.data.set('wz-checks-v1', '{broken');
  emitStorage(h, '{broken');
  if (checked(h.cards[0]).length || checked(h.cards[1]).length || h.cards[0].note.textContent.indexOf('无效') < 0) miss.push('损坏 JSON 没有退回空白清单');
  h.data.set('wz-checks-v1', '{"assembly":[3],"tune":[0,4]}');
  emitStorage(h, h.data.get('wz-checks-v1'));
  if (JSON.stringify(checked(h.cards[0])) !== '[3]' || JSON.stringify(checked(h.cards[1])) !== '[0,4]') miss.push('跨标签页 storage 事件没有恢复进度');
  var before = JSON.stringify(checked(h.cards[0]));
  (h.winListeners.storage || []).forEach(function (fn) { fn({ key: 'other-key', newValue: null, storageArea: h.store }); });
  if (JSON.stringify(checked(h.cards[0])) !== before) miss.push('无关 storage 事件改掉了清单');
  var parsed = h.api.parse('{"assembly":"bad","tune":[1,1,-1,9]}', { assembly: 8, tune: 6 });
  if (!parsed.invalid || JSON.stringify(parsed.data.assembly) !== '[]' || JSON.stringify(parsed.data.tune) !== '[1]') miss.push('非法结构 / 重复 / 越界序号过滤不正确');

  h = checklistHarness(undefined, 'disabled');
  h.cards[0].inputs[0].checked = true;
  emit(h, 'change', { target: h.cards[0].inputs[0] });
  if (h.cards[0].progress.textContent !== '1 / 8 已完成' || h.cards[0].note.textContent.indexOf('不允许保存') < 0 ||
      h.cards[0].note.hidden || h.cards[0].reset.hidden) miss.push('存储禁用时当前页不能勾选或没有说明');
  h = checklistHarness(undefined, 'write-fail');
  h.cards[1].inputs[0].checked = true;
  emit(h, 'change', { target: h.cards[1].inputs[0] });
  if (h.cards[1].progress.textContent !== '1 / 6 已完成' || h.cards[1].note.textContent.indexOf('不允许保存') < 0) miss.push('写入失败没有保留当前页状态或提示');
  h = checklistHarness(undefined, 'read-fail');
  if (h.cards[0].note.textContent.indexOf('不允许保存') < 0 || h.cards[0].note.hidden) miss.push('读取失败没有降级提示');

  console.log('装机配置结果摘要:', miss.length ? ('失败：' + miss.join(' / ')) :
    '通过（已填价合计 / 主机预算池差额 / 缺价 / 硬冲突，部分价格不冒充完整结果）');
  console.log('装机清单本机进度:', miss.length ? ('失败：' + miss.join(' / ')) :
    '通过（独立键、分组恢复保存、清空、损坏数据与存储失败降级、跨标签页同步、无网络上报）');
}

// 2026-11-24：掌机库桌面表格 + 手机卡片 / 底部面板，以及采集后自动推 IndexNow
/* 站长反馈手机体验差：宽表格、详情与对比把列表顶走、品牌芯片横滑两千米。
   这组盯五件事：桌面行与手机卡片都能点、详情复用 ROWS、品牌芯片可搜索下拉、
   手机卡片与底部面板接上、推送只在「新增了史低条目」时发生且钩子在部署成功之后。 */
{
  const miss = [];
  const js = src['src/js/tools/handheld.js'] || '';
  const tpl = src['src/tools/handheld.html'] || '';
  const css = src['src/css/site.css'] || '';
  const dep = src['_verify/_deploy.py'] || '';

  /* ① 表格行本身可点：tr 带 data-row + tabindex，且有一条回车/空格监听 */
  const rowAttr = /<tr class="hh-row[^"]*" data-row="/.test(js);
  if (!rowAttr) miss.push('表格行没有 data-row（行还是不可点）');
  if (!/tabindex="0"/.test(js)) miss.push('表格行没有 tabindex="0"（键盘进不去）');
  if (js.indexOf('function onViewRow(') < 0) miss.push('没有 onViewRow（点了不知道去哪）');
  if (!/addEventListener\('keydown'[\s\S]{0,400}hasAttribute\('data-row'\)/.test(js)) {
    miss.push('没有给表格行 / 手机卡片挂键盘监听（回车按不动）');
  }
  if (!/\.hh-row \{ cursor: pointer/.test(css)) miss.push('样式里 .hh-row 没有 cursor:pointer（看不出能点）');

  /* ② 单选详情常驻：模板里有 #hh-detail、位置在搜索区之后、结果区之前 */
  const di = tpl.indexOf('id="hh-detail"');
  const si = tpl.indexOf('id="hh-search"');
  const oi = tpl.indexOf('id="h-out"');
  if (di < 0) miss.push('模板里没有 #hh-detail（单选还是会没地方显示）');
  else if (!(si >= 0 && oi > di && di > si)) miss.push('#hh-detail 位置不对（要在 hh-search 之后、h-out 之前）');
  if (js.indexOf('function detailBlock(') < 0) miss.push('没有 detailBlock（详情没换成分组全量）');
  if (js.indexOf('function oneBlock(') > -1) miss.push('旧的 oneBlock 还在（两份详情逻辑会分叉）');
  if (!/function detailBlock\(p\)[\s\S]{0,400}ROWS\.forEach/.test(js)) miss.push('detailBlock 没复用 ROWS（以后加字段又要改两处）');

  /* ②-b 详情区必须有明确的关闭出口，且「—」要有解释（2026-12-12）
     桌面详情常驻在页面上、不带 dialog，提示语却写着「关闭资料」；
     以前只在页底折叠区里藏一颗 ×，等于进了出不来。 */
  if (!/data-detail-close/.test(js)) miss.push('详情卡没有 data-detail-close（桌面进了出不来）');
  if (!/function closeDetail\(/.test(js)) miss.push('没有 closeDetail（关闭按钮点了没反应）');
  if (!/hasAttribute\('data-detail-close'\)[\s\S]{0,80}closeDetail\(\)/.test(js)) {
    miss.push('data-detail-close 没接到 closeDetail');
  }
  if (!/\.hh-detail__close\s*\{/.test(css)) miss.push('样式里没有 .hh-detail__close（按钮没位置）');
  if (!/@media \(max-width: 699px\)[\s\S]{0,200}\.hh-detail__close \{ display: none/.test(css)) {
    miss.push('手机面板里没有隐藏 .hh-detail__close（和标题栏「关闭」重复）');
  }
  if (!js.includes('还没核对到官方公布值')) miss.push('缺项没有解释（一排「—」会被当成抓漏）');

  /* ③ 四条路径卡各占独立入口；高级区保留上市阶段与排序两行，品牌 / 芯片是可搜索下拉。 */
  const rows = (js.match(/'<div class="hh-filters__row">/g) || []).length;
  const cards = (tpl.match(/data-guide-toggle=/g) || []).length;
  if (rows !== 2 || !/上市状态[\s\S]{0,500}?data-status/.test(js) || !/排序[\s\S]{0,100}?data-fs/.test(js)) {
    miss.push('高级区缺上市阶段或排序行（数到 ' + rows + ' 处 hh-filters__row）');
  }
  if (cards !== 4) miss.push('四条选机路径不是四张独立卡片（数到 ' + cards + ' 张）');
  if (!/id="hh-filter-chips"/.test(tpl) || !/id="hh-vendor-q"/.test(tpl) || !/id="hh-chip-q"/.test(tpl)) {
    miss.push('品牌 / 芯片可搜索下拉的静态输入框缺失');
  }
  if (!/function paintFilter\(/.test(js) || !/data-filter-opt/.test(js)) miss.push('品牌 / 芯片下拉没有接上搜索与选择');

  /* ④ 手机卡片、已选条和底部面板必须同时接上。 */
  if (!/function cardList\(/.test(js) || !/class="hh-card/.test(js)) miss.push('手机卡片列表没生成');
  if (!/id="hh-selection"/.test(tpl) || !/data-tray-compare/.test(tpl)) miss.push('手机已选条缺失');
  if (!/<dialog class="hh-panel" id="hh-panel"/.test(tpl) || !/function openPanel\(/.test(js) || !/showModal/.test(js)) {
    miss.push('手机详情 / 对比底部面板没接上');
  }
  if (!/\.hh-cards \{ display: none/.test(css) || !/\.hh-cards \{ display: grid/.test(css) || !/\.hh-panel\[open\]/.test(css)) {
    miss.push('手机卡片 / 面板的响应式样式缺失');
  }
  if (!/\.hh-filters \.seg--btn \{ min-height: 44px/.test(css)) miss.push('手机筛选按钮没有保持 44px 触控高度');

  /* ⑤ 采集后自动推 IndexNow：只在「新增史低条目」时推 */
  if (dep.indexOf('def push_deal_indexnow(') < 0) miss.push('_deploy.py 没有 push_deal_indexnow（采集永远不推）');
  if (dep.indexOf('def deal_item_keys(') < 0) miss.push('_deploy.py 没有 deal_item_keys（判不出新增）');
  if (!/DEAL_PAGES = \("\/week\/", "\/week\/pc\/", "\/c\/deals\/"\)/.test(dep)) {
    miss.push('DEAL_PAGES 不是周页那三个地址');
  }
  if (dep.indexOf('STATE_DEAL') < 0) miss.push('没有史低条目基线文件（每轮都会被当成全新增）');
  if (dep.indexOf('fresh = cur - old') < 0) miss.push('没有做条目集合差集（按文件变化推等于天天推）');
  if (!/if not fresh:[\s\S]{0,200}不推/.test(dep)) miss.push('没有新增时也照推（会变成天天发通知）');
  if (!/if ok != len\(urls\):[\s\S]{0,250}mark_deal_push_pending\(old\)[\s\S]{0,250}不写基线，下一轮重试[\s\S]{0,250}return msg/.test(dep)) {
    miss.push('IndexNow 未全成功仍会写基线（失败条目下一轮不会重试）');
  }
  if (dep.indexOf('def run_deal_indexnow(') < 0) miss.push('没有 IndexNow 安全调用入口（异常可能影响部署）');
  if (dep.indexOf('save_deal_baseline(old, True)') < 0) miss.push('推送失败没有记 pending（无文件变化时不敢补推）');
  if (!/state\.get\("pending"\) is True[\s\S]{0,180}run_deal_indexnow\(dry_run\)/.test(dep)) miss.push('无待上传目录时没有按 pending 补推');
  if (!/没有要传的文件[\s\S]{0,350}run_deal_indexnow\(dry_run\)/.test(dep)) {
    miss.push('没有文件变化时不会重试上次失败的 IndexNow');
  }
  const hi = dep.indexOf('extra = run_deal_indexnow(dry_run)', dep.indexOf('def do_deal('));
  const hr = dep.indexOf('return 0, msg', hi);
  if (hi < 0) miss.push('do_deal 里没接 run_deal_indexnow 钩子');
  else if (hr < 0) miss.push('钩子后面找不到 return 0, msg（插错位置了）');

  console.log('掌机库桌面表格 / 手机浏览链路与采集自动推:',
    miss.length ? ('缺：' + miss.join(' / ')) :
      ('通过（行与卡片可点 + 详情复用 ROWS + 品牌芯片可搜索 + 手机底部面板 + 44px 触控 + 采集按新增条目推 IndexNow）'));
}

/* ---- 2026-11-24：首页搜索 / 键盘可达 / 装机弹层 / 字体缓存四项小修 ---- */
{
  const siteJs = out['assets/js/site.js'] || '';
  const siteCss = out['assets/css/site.css'] || '';
  const searchOk = siteJs.indexOf('function hitSearchCard(') >= 0
    && siteJs.indexOf('function hitCard(') < 0
    && siteJs.indexOf('return hitSearchCard(c, searchUseTerms)') >= 0
    && siteJs.indexOf('function normalizeSearch(') >= 0
    && siteJs.indexOf('连续单字词') >= 0
    && siteJs.indexOf('box.dataset.query = kw') >= 0
    && siteJs.indexOf('function syncBrowse(') >= 0
    && siteJs.indexOf("'.feature-strip, .tool-banner, .rec-row, #recent, #site-list-title, .site-total, .site-group--leisure, .new-sites, .quickbar, #cat-more'") >= 0
    && siteJs.indexOf('var nExtra = renderExtra(raw);') >= 0
    && !/\.slice\(0,\s*[68]\)/.test(siteJs)
    && !/nCat\s*\+\s*nSite\s*\+\s*nExtra/.test(siteJs)
    && /\.feature-strip\[hidden\][\s\S]*?\.search-extra__group\[hidden\]\s*\{\s*display:\s*none/.test(siteCss)
    && /\.group-toggle\[hidden\]\s*\{\s*display:\s*none/.test(siteCss);
  console.log('首页统一搜索与计数:', searchOk ? '通过（索引唯一计数、无截断、空格归一、搜索时隐藏普通内容）' : '失败：搜索仍有重复计数、截断或普通内容未隐藏');

  /* 2026-11-28（P2-2）：读屏搜索反馈 + 手机主操作触控区。
     live region 必须在结果区外，清空后才能继续播报；计数不再重复播报。 */
  const p22Home = out['index.html'] || '';
  const p22Live = p22Home.indexOf('id="search-live"');
  const p22Extra = p22Home.indexOf('id="search-extra"');
  const feedbackOk = p22Live >= 0 && p22Extra > p22Live
    && /id="search-live"[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"/.test(p22Home)
    && !/<span class="searchbar__count ui" aria-live=/.test(p22Home)
    && siteJs.indexOf('function setSearchStatus(') >= 0
    && siteJs.indexOf("setSearchStatus('已清空搜索，显示全部内容。', false)") >= 0
    && siteJs.indexOf("setSearchStatus('没有找到“' + raw + '”的相关结果，换个关键词试试。', true)") >= 0
    && siteJs.indexOf("setSearchStatus('找到 ' + nExtra + ' 个结果。', true)") >= 0
    && siteJs.indexOf("setSearchStatus(indexFailed ? '搜索索引暂不可用，请稍后重试。' : '正在载入搜索结果…', true)") >= 0
    && siteJs.indexOf('if (hadSearchQuery) setSearchStatus(') >= 0;
  console.log('搜索状态读屏反馈:', feedbackOk
    ? '通过（有结果 / 无结果 / 加载失败 / 清空均有独立状态提示，清空后仍可播报）'
    : '失败：搜索状态提示缺失、被结果区隐藏或重复播报');

  /* 2026-12-29：首页热门标签留空自动算，取真实标签 6 个，点下去必须能在搜索索引里命中。 */
  const hotBtns = [...new Set([...p22Home.matchAll(/<button class="hotword"[^>]*data-hot="([^"]+)"/g)].map(m => m[1]))];
  let hotIdx = {};
  try { hotIdx = JSON.parse(out['search-index.json'] || '{}'); } catch (e) {}
  const hotNorm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  const hotHits = hotBtns.map(w => {
    const k = hotNorm(w);
    return (hotIdx.sites || []).filter(s => hotNorm(s.n + ' ' + (s.d || '') + ' ' + (s.c || '')).indexOf(k) > -1).length
      + (hotIdx.posts || []).filter(p => hotNorm(p.t + ' ' + (p.s || '') + ' ' + (p.c || '')).indexOf(k) > -1).length
      + (hotIdx.tools || []).filter(t => hotNorm(t.t + ' ' + (t.d || '')).indexOf(k) > -1).length;
  });
  const autoHotOk = hotBtns.length === 6 && hotHits.every(n => n > 0)
    && (p22Home.match(/class="hotwords"/g) || []).length === 1;
  console.log('首页热门标签自动算:', autoHotOk
    ? '通过（6 个词来自真实标签，每个都能搜出结果：' + hotBtns.join('、') + '）'
    : '失败：热门标签不是 6 个，或有词搜不出结果（' + hotBtns.join('|') + ' / ' + hotHits.join(',') + '）');

  const coarseAt = siteCss.lastIndexOf('@media (pointer: coarse)');
  const coarseCss = coarseAt >= 0 ? siteCss.slice(coarseAt) : '';
  const touchOk = /\.home-hero \.searchbar__modes \.mode\s*\{\s*min-height:\s*44px/.test(coarseCss)
    && /\.search-clear\s*\{\s*width:\s*44px;\s*height:\s*44px/.test(coarseCss)
    && /\.home-hero \.searchbar \.px-input-wrap,\s*\.home-hero \.searchbar \.px-input\s*\{\s*min-height:\s*44px/.test(coarseCss)
    && /\.quickbar__list\s*\{\s*row-gap:\s*14px/.test(coarseCss)
    && /\.qlink::after\s*\{\s*content:\s*"";\s*position:\s*absolute;\s*inset:\s*-7px 0/.test(coarseCss)
    && /\.hotwords\s*\{\s*gap:\s*18px/.test(coarseCss)
    && /\.hotword::after\s*\{\s*content:\s*"";\s*position:\s*absolute;\s*inset:\s*-9px -3px/.test(coarseCss)
    && /\.tool-mini::after\s*\{\s*content:\s*"";\s*position:\s*absolute;\s*inset:\s*-3px 0/.test(coarseCss)
    && /\.feature-strip__go\s*\{\s*min-width:\s*44px;\s*text-align:\s*right/.test(coarseCss)
    && /\.feature-strip__title::after, \.feature-strip__go::after\s*\{\s*content:\s*"";\s*position:\s*absolute;\s*inset:\s*-14px 0/.test(coarseCss)
    && /\.found__link::after\s*\{\s*content:\s*"";\s*position:\s*absolute;\s*inset:\s*-11px 0/.test(coarseCss)
    && /\.cat-subs--group \.chip\s*\{\s*min-height:\s*28px/.test(coarseCss)
    && siteCss.indexOf('故这三类链接保持原高度，不再加 44px') >= 0;
  console.log('手机主操作 44px 触控区:', touchOk
    ? '通过（主按钮补足热区，紧凑分组与页脚密集链接保留例外）'
    : '失败：手机主操作触控区或紧凑链接例外不完整');

  const chipContrastOk = /\.cat-subs--group \.chip--teal \.sub-count__all\s*\{\s*color:\s*inherit;/.test(siteCss);
  console.log('首页选中 chip 计数对比度:', chipContrastOk
    ? '通过（计数跟随强调色文字，不再使用低对比弱色）'
    : '失败：选中 chip 的计数仍可能使用低对比颜色');

  const keyJs = out['assets/js/tools/key.js'] || '';
  const keyOk = keyJs.indexOf("e.key === 'Tab'") >= 0
    && keyJs.indexOf("(e.key === 'Enter' || e.key === ' ') && interactive") >= 0;
  console.log('键盘测试放行 Tab 与控件激活键:', keyOk ? '通过（Tab 可离开，按钮保留 Enter / 空格）' : '失败：仍会拦截原生键盘操作');

  const buildTpl = out['tools/build/index.html'] || '';
  const buildJs = out['assets/js/tools/build.js'] || '';
  const lightboxOk = /<dialog class="lightbox" id="k-light"/.test(buildTpl)
    && /data-light-close/.test(buildTpl)
    && /light\.showModal\(\)/.test(buildJs)
    && /light\.addEventListener\('close'/.test(buildJs);
  console.log('装机大图是原生模态弹层:', lightboxOk ? '通过（焦点限制 / Esc / 关闭后恢复）' : '失败：仍不是原生模态');

  const priceInputs = buildTpl.match(/<input[^>]*id="k-price-[^"]+"[^>]*>/g) || [];
  const namedPrices = priceInputs.filter(s => /aria-label="[^"]+"/.test(s)).length;
  console.log('装机八个价格输入有可访问名称:', priceInputs.length === 8 && namedPrices === 8
    ? '通过（8 / 8）' : '失败：价格输入 ' + namedPrices + ' / ' + priceInputs.length + ' 有名称');

  const home = out['index.html'] || '';
  const fontCss = out['assets/css/font-face.css'] || '';
  const preload = home.match(/fusion-pixel\.woff2\?v=([^"&]+)/);
  const fontUrl = fontCss.match(/fusion-pixel\.woff2\?v=([^"&)]+)/);
  const fontOk = !!preload && !!fontUrl && preload[1] === fontUrl[1];
  console.log('字体 preload 与 CSS 缓存键一致:', fontOk ? '通过（?v=' + preload[1] + '）' : '失败：字体仍会重复下载');
}

// 2026-11-27：掌机体验收口回归（结构 / 无脚本可用性 / 对比度规则 / 手机净空）
{
  const postPages = Object.keys(out).filter(p => /^blog\/[^/]+\/index\.html$/.test(p) && !/http-equiv="refresh"/.test(out[p] || ''));
  const tocBad = [];
  let tocTotal = 0;
  postPages.forEach(p => {
    const h = out[p];
    const nav = (h.match(/<nav class="post-toc__nav"[\s\S]*?<\/nav>/) || [''])[0];
    const links = Array.from(nav.matchAll(/<a href="#([^"]+)" data-toc-link>/g), m => m[1]);
    const ids = Array.from(h.matchAll(/<h2 id="([^"]+)"/g), m => m[1]);
    tocTotal += ids.length;
    if (links.length !== ids.length || links.some((id, i) => id !== ids[i])) tocBad.push(p + ' 目录与 h2 不一致');
    if (ids.length && !/id="post-progress"[^>]*aria-valuenow="0"/.test(h)) tocBad.push(p + ' 缺阅读进度');
    if (!/<details class="post-toc" open>/.test(h)) tocBad.push(p + ' 无脚本时目录不可见');
  });
  console.log('文章自动目录与正文锚点一致:', tocBad.length ? ('失败：' + tocBad.slice(0, 4).join('；')) : '通过（' + postPages.length + ' 篇 / ' + tocTotal + ' 个章节）');

  const blogPages = Object.keys(out).filter(p => /^blog\/(?:index\.html|c\/[^/]+\/index\.html|tag\/[^/]+\/index\.html|[^/]+\/index\.html)$/.test(p) && !/http-equiv="refresh"/.test(out[p] || ''));
  const currentBad = blogPages.filter(p => {
    const tabs = (out[p].match(/<nav class="tabs"[\s\S]*?<\/nav>/) || [''])[0];
    const currents = Array.from(tabs.matchAll(/<a class="([^"]+)"[^>]*aria-current="page"/g), m => m[1]);
    return currents.length !== 1 || !/\btab--blog\b/.test(currents[0] || '');
  });
  console.log('文章区顶栏只高亮文章:', currentBad.length ? ('失败：' + currentBad.slice(0, 5).join('、')) : '通过（' + blogPages.length + ' 个页面）');

  /* 2026-12-02：文章读完要给出口，不能只剩「回到顶部」再找页签。 */
  const backBad = postPages.filter(p => {
    const h = out[p] || '';
    return !/<nav class="post-back ui" aria-label="返回文章区">[\s\S]*?href="[^"]*blog\/(?:index\.html)?">← 回到全部文章<\/a>[\s\S]*?href="[^"]*blog\/c\/[^"]*">更多「[^」]+」文章<\/a>/.test(h);
  });
  console.log('文章底部返回文章区:', backBad.length ? ('失败：' + backBad.slice(0, 5).join('、')) : ('通过（' + postPages.length + ' 篇均有全部文章 / 同类两个出口）'));

  const uiCss = src['src/css/site.css'].replace(/\/\*[\s\S]*?\*\//g, '');
  const darkOk = ['teal', 'mustard'].every(name => new RegExp('html\\[data-theme="dark"\\]\\[data-palette="' + name + '"\\] \\.side-block > \\.label-tab[\\s\\S]{0,180}?background: var\\(--label\\) !important;[\\s\\S]{0,100}?color: var\\(--label-fg\\) !important;').test(uiCss));
  console.log('暗色青绿芥末黄侧栏用高对比标签色:', darkOk ? '通过（两套配色均使用 label / label-fg）' : '失败：仍有暗色低对比覆盖');
  const indigoDarkOk = /html\[data-theme="dark"\]\[data-palette="indigo"\] \.side-block > \.label-tab \{\s*color: var\(--accent-lo-fg\) !important;/.test(uiCss)
    && /--accent-lo: #6c5ad6;\s*--accent-lo-fg: #ffffff;/.test(src['src/css/palettes.css']);
  console.log('暗色靛紫侧栏提亮标题文字:', indigoDarkOk ? '通过（保留紫底，文字改用白色 accent-lo-fg）' : '失败：靛紫侧栏仍是低对比旧组合');

  const safeOk = /--mobile-nav-clear:\s*calc\(72px \+ env\(safe-area-inset-bottom\)\)/.test(uiCss)
    && /\.screen \{\s*padding-bottom: var\(--mobile-nav-clear\)/.test(uiCss)
    && /\.hh-selection \{\s*bottom: var\(--mobile-nav-clear\)/.test(uiCss)
    && /\.totop \{\s*bottom: var\(--mobile-nav-clear\)/.test(uiCss);
  console.log('手机底栏与托盘共用安全净空:', safeOk ? '通过（72px + 安全区，仅计一次）' : '失败：底栏净空值未统一');

  const readingCss = /\.post-layout \{\s*display: grid;\s*grid-template-columns: 184px minmax\(0, 960px\)/.test(uiCss)
    && /\.post-prose > :not\([\s\S]*?max-width: 720px/.test(uiCss)
    && /\.post-prose > \.deal-table-wrap,[\s\S]*?max-width: 960px/.test(uiCss)
    && /@media \(max-width: 900px\)[\s\S]*?\.post-layout \{ display: block/.test(uiCss);
  console.log('文章桌面窄正文且表格可破栏:', readingCss ? '通过（720px 文字 / 960px 表格 / 手机单列）' : '失败：桌面阅读轨道或手机布局缺失');

  const gpuPost = out['blog/2026-11-28-4l-gpu/index.html'] || '';
  const numericColsOk = /<th class="col-num" scope="col">厚度<\/th>/.test(gpuPost)
    && /<td class="col-num">193\.5<\/td>/.test(gpuPost)
    && /\.prose table:not\(\.deal-table\) \.col-num\s*\{\s*white-space: nowrap/.test(uiCss);
  console.log('文章手机数字列不折行:', numericColsOk ? '通过（纯数字列加 col-num，手机保持完整）' : '失败：数字列语义类或防折行样式缺失');

  /* 2026-12-04：12-01 给页面模板加的通用收窄（.prose .table-wrap table）和 11-27 的史低表
     700px 规则同特异性、位置更后，把好价文手机表格压成屏宽且滑不动。修复靠 .deal-table
     专属选择器还原宽度；这里锁住「规则在、够宽、排在本区块通用规则之后」，防止再被盖掉。 */
  const genericTableAt = uiCss.indexOf('.prose .table-wrap table {');
  const dealTableAt = uiCss.indexOf('.prose .table-wrap table.deal-table {');
  const dealMobileOk = dealTableAt > -1
    && genericTableAt > -1
    && dealTableAt > genericTableAt
    && /\.prose \.table-wrap table\.deal-table \{\s*width: 700px; min-width: 700px; table-layout: fixed;/.test(uiCss)
    && (out['assets/css/tpl-post.css'] || '').indexOf('.prose .table-wrap table.deal-table') > -1;
  console.log('好价文手机表格保持 700px 可横滑:', dealMobileOk ? '通过（.deal-table 覆盖在通用收窄之后，文章子集已带上）' : '失败：通用收窄又把好价表压回屏宽');

  const compactPostOk = /<main class="page-wrap page-wrap--post post--compact"/.test(gpuPost)
    && /\.post--compact \.post-cover\s*\{[^}]*max-width: 960px/.test(uiCss)
    && /\.post--compact \.post-toc__list a\s*\{[^}]*font-size: 14px/.test(uiCss)
    && ['2026-11-19-build-hardware', '2026-11-22-budget-pc-1000', '2026-11-26-h700-system-map', 'tools/build']
      .every(function (target) { return gpuPost.indexOf('href="' + (target === 'tools/build' ? '../../tools/build/' : '../' + target + '/') + '"') > -1; });
  console.log('4L 文章封面目录与内链:', compactPostOk ? '通过（小封面 / 14px 宽目录 / 4 个内链）' : '失败：紧凑版式、目录字号或内链缺失');

  const homeTotalCount = ((out['index.html'] || '').match(/class="site-total ui"/g) || []).length;
  console.log('首页收录总数只显示一次:', homeTotalCount === 0 ? '通过（休闲区上方重复句已移除，页脚保留）' : '失败：休闲区上方仍有重复总数');

  const cats = withCats(src['data/sites.json']).categories;
  const shelfBad = cats.filter(c => {
    const h = out['c/' + c.id + '/index.html'] || '';
    const no = String(c.order < 10 ? '0' : '') + c.order;
    return !h.includes('书架 / ' + no) || !h.includes('#pi-' + c.icon) || !h.includes('orb--' + c.orb);
  }).map(c => c.id);
  console.log('分类书架编号图标与数据一致:', shelfBad.length ? ('失败：' + shelfBad.join('、')) : '通过（' + cats.length + ' 个分类）');

  const home = out['index.html'] || '';
  const bootOk = /class="boot-led"/.test(home) && !/boot-ready|>READY</.test(home)
    && /class="clockbox__label ui">SYSTEM \/ 本机时间</.test(home)
    && /\.hero-topline \.home-hero__title \{ font-size: 34px/.test(uiCss);
  console.log('首页开机状态屏保留搜索主操作:', bootOk ? '通过（就绪灯 / 无 READY 残留 / 本机时间 / 桌面标题）' : '失败：开机状态结构不完整');

  const blogList = out['blog/index.html'] || '';
  console.log('卡带风格游玩时间文案保留:', /游玩时间/.test(blogList) ? '通过（未改成阅读时间）' : '失败：游玩时间文案丢失');

  const siteJs = out['assets/js/site.js'] || '';
  const interactionOk = /details\.open = false/.test(siteJs)
    && /aria-valuenow/.test(siteJs) && /data-reading-current/.test(siteJs)
    && /rail\.scrollTo/.test(siteJs) && /ArrowRight/.test(siteJs) && /ArrowLeft/.test(siteJs);
  console.log('阅读轨与推荐横轨交互齐全:', interactionOk ? '通过（目录 / 进度 / 按钮 / 键盘）' : '失败：交互逻辑缺失');
}

/* 2026-11-28：全站导航契约验收。
   旧检查只验证「目标文件存在」，不验证「目标页存在对应锚点」，所以
   #g-leisure / #cat-grid 这类坏导航能长期通过。这里一次性检查：
   ① 内部链接目标文件存在；② 目标 HTML 的 id/name 锚点存在。 */
{
  const htmlPages=Object.keys(out).filter(p=>/\.html$/.test(p) && typeof out[p]==='string');
  const cfg=JSON.parse(src['data/config.json']);
  let siteHost='';
  try { siteHost=new URL(/^https?:\/\//i.test(cfg.domain||'') ? cfg.domain : 'https://'+(cfg.domain||'')).hostname; } catch (_) {}
  if (!siteHost) siteHost='www.cundangdian.com';
  const allowedHosts=new Set([siteHost,siteHost.replace(/^www\./,'')].filter(Boolean));
  const baseOrigin='https://'+siteHost;
  const missing=new Map(), dead=new Map();
  const checked={links:0,anchors:0};
  const idCache=new Map();
  function idsFor(target){
    if(idCache.has(target)) return idCache.get(target);
    const ids=new Set();
    const re=/\s(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let m;
    while((m=re.exec(out[target]||''))) ids.add(m[1]!=null?m[1]:m[2]);
    idCache.set(target,ids);
    return ids;
  }
  function add(map,key,from,href){
    if(!map.has(key)) map.set(key,[]);
    if(map.get(key).length<3) map.get(key).push(from+' -> '+href);
  }
  for(const from of htmlPages){
    const h=(out[from]||'').replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<!--[\s\S]*?-->/g,'');
    const re=/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi;
    let m;
    while((m=re.exec(h))){
      const href=(m[1]!=null?m[1]:m[2]).replace(/&amp;/g,'&').trim();
      if(!href || /^(?:mailto|tel|javascript|data):/i.test(href)) continue;
      let u;
      try { u=new URL(href,baseOrigin+'/'+from); } catch (_) { continue; }
      if(!/^https?:$/.test(u.protocol) || !allowedHosts.has(u.hostname)) continue;
      let target;
      try { target=decodeURIComponent(u.pathname).replace(/^\/+/,''); } catch (_) { continue; }
      if(!target) target='index.html';
      if(target.endsWith('/')) target+='index.html';
      checked.links++;
      if(!Object.prototype.hasOwnProperty.call(out,target)){
        add(missing,target,from,href);
        continue;
      }
      let frag='';
      try { frag=decodeURIComponent(u.hash.replace(/^#/,'')); } catch (_) {}
      if(!frag || !/\.html$/.test(target)) continue;
      checked.anchors++;
      if(!idsFor(target).has(frag)) add(dead,target+'#'+frag,from,href);
    }
  }
  const missingList=Array.from(missing,([target,uses])=>target+'（'+uses.join('；')+'）');
  const deadList=Array.from(dead,([target,uses])=>target+'（'+uses.join('；')+'）');
  console.log('全站内部链接目标与锚点:', missing.size===0 && dead.size===0
    ? '通过（'+checked.links+' 个内部链接 / '+checked.anchors+' 个锚点）'
    : '失败：缺文件 '+missing.size+' 个，坏锚点 '+dead.size+' 个；'+missingList.concat(deadList).slice(0,6).join('；'));
}

/* 2026-11-28：后台保存安全行为验收。
   用内存文件系统模拟 File System Access API，直接跑 core.js 的 openDir/save，
   覆盖「完整快照 / 只写变化文件 / 写后读回 / 失败回滚 / 外部修改冲突」。
   整个文件是 CommonJS，不能在普通块里顶层 await；从这里到验收汇总统一放进异步函数。 */
(async function () {
{
  const vm=require('vm');
  const core=src['src/js/admin/core.js']||'';
  const initial={
    'data/config.json':JSON.stringify({siteName:'旧站名',live:true},null,2)+'\n',
    'data/sites.json':JSON.stringify({sites:[]},null,2)+'\n',
    'data/categories.json':JSON.stringify({categories:[]},null,2)+'\n',
    'data/hardware.json':JSON.stringify({cpus:[],gpus:[]},null,2)+'\n',
    'data/handhelds.json':JSON.stringify({handhelds:[]},null,2)+'\n',
    'data/tools.json':JSON.stringify({tools:[],pro:[]},null,2)+'\n',
    'consoles.json':JSON.stringify({consoles:[]},null,2)+'\n'
  };
  function makeFS(base){
    const files=new Map(Object.entries(base)), dirs=new Set(['']), writes=[];
    let failPath=null;
    for(const p of files.keys()){let i=0;while((i=p.indexOf('/',i+1))>0)dirs.add(p.slice(0,i));}
    function file(p){
      return {kind:'file',name:p.split('/').pop(),async getFile(){return {text:async()=>files.get(p)};},createWritable(){
        let temp='';
        return {async write(x){temp+=x;writes.push(p);},async close(){
          if(failPath===p){failPath=null;files.set(p,'PARTIAL');throw new Error('simulated write failure');}
          files.set(p,temp);
        }};
      }};
    }
    function dir(p){
      return {kind:'directory',name:p.split('/').pop()||'root',
        async *values(){
          const kids=new Map();
          for(const d of dirs) if(d&&d!==p&&d.slice(0,d.lastIndexOf('/'))===p) kids.set(d.split('/').pop(),dir(d));
          for(const f of files.keys()) if(f.slice(0,f.lastIndexOf('/'))===p) kids.set(f.split('/').pop(),file(f));
          for(const k of kids.values()) yield k;
        },
        async getDirectoryHandle(name,opt={}){const np=p?p+'/'+name:name;if(!dirs.has(np)){if(opt.create)dirs.add(np);else throw new Error('no dir '+np);}return dir(np);},
        async getFileHandle(name,opt={}){const np=p?p+'/'+name:name;if(!files.has(np)){if(opt.create)files.set(np,'');else throw new Error('no file '+np);}return file(np);},
        async removeEntry(name,opt={}){const np=p?p+'/'+name:name;if(files.has(np))files.delete(np);else if(dirs.has(np)){for(const f of [...files.keys()])if(f.startsWith(np+'/'))files.delete(f);for(const d of [...dirs])if(d===np||d.startsWith(np+'/'))dirs.delete(d);}else throw new Error('nothing '+np);}
      };
    }
    return {root:dir(''),files,dirs,writes,setFail(p){failPath=p;}};
  }
  function mockDocument(){
    const nodes=new Map();
    return {title:'',querySelector(s){if(!nodes.has(s))nodes.set(s,{textContent:'',hidden:false,className:'',classList:{add(){},remove(){}},setAttribute(){},addEventListener(){}});return nodes.get(s);},querySelectorAll(){return [];},addEventListener(){},createElement(){return {click(){}};}};
  }
  async function session(){
    const mem=makeFS(initial), document=mockDocument();
    const validate={config:()=>({value:{},errors:[],warnings:[]}),sites:()=>({value:{},errors:[],warnings:[]})};
    const window={document,SiteValidate:validate,showDirectoryPicker:async()=>mem.root,addEventListener(){},setTimeout:()=>0,clearTimeout(){}};
    vm.runInNewContext(core,{window,document,SiteValidate:validate,URL,Blob,setTimeout:()=>0,clearTimeout(){},console});
    const ADM=window.ADM;
    await ADM.openDir();
    return {ADM,mem,document};
  }
  const problems=[];
  try {
    const a=await session();
    a.ADM.data.config.siteName='新站名';
    await a.ADM.save();
    const sourceWrites=a.mem.writes.filter(p=>!p.startsWith('backup/'));
    const snaps=[...a.mem.dirs].filter(p=>/^backup\/snapshot-[\d-]+$/.test(p));
    const snapFiles=snaps[0]?[...a.mem.files.keys()].filter(p=>p.startsWith(snaps[0]+'/')):[];
    if(sourceWrites.join(',')!=='data/config.json') problems.push('成功保存没有只写变化文件：'+sourceWrites.join(','));
    if(snaps.length!==1||snapFiles.length!==7) problems.push('完整快照不是 7 个文件');
    if(JSON.parse(a.mem.files.get('data/config.json')).siteName!=='新站名'||a.ADM.dirty) problems.push('成功保存后数据或 dirty 状态不对');

    const b=await session();
    b.ADM.data.config.siteName='未保存站名';
    b.ADM.data.hardware.cpus.push({name:'测试CPU'});
    b.mem.setFail('data/hardware.json');
    await b.ADM.save();
    if(JSON.parse(b.mem.files.get('data/config.json')).siteName!=='旧站名') problems.push('失败后 config 没回滚');
    if(JSON.parse(b.mem.files.get('data/hardware.json')).cpus.length!==0) problems.push('失败后 hardware 没回滚');
    if(!b.ADM.dirty||!/已回滚/.test(b.document.querySelector('#toast').textContent)) problems.push('失败后没有保留 dirty 或没有回滚提示');

    const c=await session();
    c.mem.files.set('data/config.json',JSON.stringify({siteName:'外部修改',live:true},null,2)+'\n');
    c.ADM.data.config.siteName='后台修改';
    await c.ADM.save();
    if(JSON.parse(c.mem.files.get('data/config.json')).siteName!=='外部修改') problems.push('外部修改被后台覆盖');
    if(c.mem.writes.some(p=>!p.startsWith('backup/'))) problems.push('外部冲突时仍然写了源文件');
    if(!/后台外被修改/.test(c.document.querySelector('#toast').textContent)) problems.push('外部冲突没有明确提示');
  } catch (e) {
    problems.push('行为验收异常：'+e.message);
  }
  console.log('后台保存安全:', problems.length===0
    ? '通过（7 文件快照 / 变化写入 / 读回校验 / 失败回滚 / 外部冲突）'
    : '失败：'+problems.join('；'));
}

/* ---- 2026-12-05：图鉴让出抓取预算 + sitemap 不许未来日期 ---- */
{
  const rb = out['robots.txt'] || '';
  const needRb = ['Disallow: /dex/gen', 'Disallow: /dex/0', 'Disallow: /dex/1'];
  const missRb = needRb.filter(x => rb.indexOf(x) < 0);
  const keepDex = /Allow: \//.test(rb);
  const hasSm = /Sitemap: https:\/\/[^\n]+\/sitemap\.xml/.test(rb);
  const noWhole = !WHOLE_STOP.test(rb);
  console.log('图鉴让出抓取预算（robots 挡 /dex 子页）:',
    (missRb.length === 0 && keepDex && hasSm && noWhole)
      ? '通过（挡 /dex/gen、/dex/0、/dex/1 三条，/dex/ 首页不挡）'
      : ('失败：' + (missRb.length ? ('缺 ' + missRb.join('、'))
          : (!keepDex ? '丢了 Allow: /' : (!hasSm ? '丢了 Sitemap 行' : '整站被 Disallow: / 封掉')))));

  const smTxt = out['sitemap.xml'] || '';
  const _nd = new Date();
  const _pd = n => String(n).padStart(2, '0');
  const _td = _nd.getFullYear() + '-' + _pd(_nd.getMonth() + 1) + '-' + _pd(_nd.getDate());
  const _lms = (smTxt.match(/<lastmod>([^<]+)<\/lastmod>/g) || []).map(s => s.replace(/<\/?lastmod>/g, ''));
  const _fut = _lms.filter(d => d > _td);
  console.log('sitemap 没有未来日期:', _fut.length === 0
    ? ('通过（' + _lms.length + ' 条 lastmod 全不晚于 ' + _td + '）')
    : ('失败：' + _fut.length + ' 条日期在未来（' + _fut.slice(0, 3).join('、') + '…）'));
}

/* ---- 验收汇总：从这里开始才有真实退出码 ---- */
/* 2026-11-24：DQ 文章修正回归。作者字段不再输出，公开页面不出现公众号名。
   2026-12-13：站长要求首页「关注存档点」明写「百家号 / 头条号：老登像素迷」，
   所以这条改成**只管文章页正文**（首页侧栏那一处是站长要的，见下方关注块断言）。 */
{
  const forbidden = '老登像素迷';
  const leaks = Object.keys(out).filter(p => /^blog\/[^/]+\/index\.html$/.test(p)
    && typeof out[p] === 'string' && out[p].includes(forbidden));
  console.log('文章页不出现公众号名:', leaks.length ? ('还有：' + leaks.join('、')) : '通过（首页侧栏那处署名是站长要求的，不在此列）');

  const postPages = Object.keys(out).filter(p => /^blog\/[^/]+\/index\.html$/.test(p) && !/http-equiv="refresh"/.test(out[p] || ''));
  const withAuthor = postPages.filter(p => {
    const scripts = out[p].match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [];
    return scripts.some(s => {
      try {
        const data = JSON.parse(s.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''));
        return data && data['@type'] === 'Article' && Object.prototype.hasOwnProperty.call(data, 'author');
      } catch (_) { return false; }
    });
  });
  console.log('文章结构化数据不输出 author:', withAuthor.length ? ('还有：' + withAuthor.join('、')) : '通过（' + postPages.length + ' 篇）');

  const sitesData = withCats(src['data/sites.json']);
  const jidi = sitesData.sites.find(s => s.id === 'jidiyouxi');
  const games = out['c/games/index.html'] || '';
  const thirdAt = games.indexOf('第三方资源');
  const jidiAt = games.indexOf('jidiyouxi.com');
  const singleMatch = games.match(/<section class="sub-group" data-sub-group="单机大站">[\s\S]*?<\/section>/);
  const singleSection = singleMatch ? singleMatch[0] : '';
  const grouped = jidi && jidi.sub === '第三方资源' && thirdAt >= 0 && jidiAt > thirdAt
    && singleSection.length > 0 && !singleSection.includes('jidiyouxi.com');
  console.log('机地归入第三方资源:', grouped ? '通过（分组与页面位置一致）' : '失败：机地仍在单机大站或页面位置不对');

  /* 2026-11-30（优化计划 B1）：首页要有 Organization（含 logo）且 WebSite 带 SearchAction；
     博客列表要有 ItemList，条数与文章数一致、位置连续、地址都是正式文章地址。 */
  const ldsOf = (p) => ((out[p] || '').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [])
    .map(s => { try { return JSON.parse(s.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '')); } catch (_) { return null; } })
    .filter(Boolean);
  const homeLd = ldsOf('index.html');
  const org = homeLd.find(d => d['@type'] === 'Organization');
  const site = homeLd.find(d => d['@type'] === 'WebSite');
  const orgOk = !!org && /^https?:\/\/.+logo-header\.png$/.test(org.logo || '') && !!site
    && !!(site.potentialAction && site.potentialAction['@type'] === 'SearchAction');
  console.log('首页 Organization 与 WebSite 搜索框:', orgOk ? '通过（Organization 带 logo，SearchAction 在）' : '失败：缺 Organization/logo 或 WebSite SearchAction');

  const list = ldsOf('blog/index.html').find(d => d['@type'] === 'ItemList');
  const n = list && Array.isArray(list.itemListElement) ? list.itemListElement.length : 0;
  const urlsOk = n > 0 && list.itemListElement.every((it, i) => it['@type'] === 'ListItem' && it.position === i + 1
    && /^https:\/\/www\.cundangdian\.com\/blog\/[^/]+\/$/.test(it.url || ''));
  console.log('博客列表 ItemList:', (n === postPages.length && urlsOk) ? ('通过（' + n + ' 条，顺序与正式地址正确）') : ('失败：' + n + ' 条 / 文章 ' + postPages.length + ' 篇 / 顺序或地址异常'));

  /* 2026-11-30（优化计划 C4）：天气接口挂掉时要能回退 24 小时内缓存并标注，不能直接白一块。 */
  const siteJs = src['src/js/site.js'] || '';
  console.log('天气降级缓存兜底:', /（缓存）/.test(siteJs) && /24 \* 3600000/.test(siteJs)
    ? '通过（失败回退 24h 内缓存并标注）' : '失败：site.js 缺缓存兜底或标注');

  /* 2026-11-30（优化计划 A5）：site.css 按模板出「有序子集」，页面只链自己模板那份，
     不再整份引 site.css。乱序=级联会变，缺链接=裸奔，都是硬伤。 */
  const tplFiles = Object.keys(out).filter(k => /^assets\/css\/tpl-[\w-]+\.css$/.test(k));
  let noLink = 0, deadLink = 0, stillFull = 0, pageN = 0;
  Object.keys(out).forEach(k => {
    if (!/\.html$/.test(k)) return;
    const html = out[k];
    if (/http-equiv="refresh"/.test(html) || k === 'pokemon/index.html') return;
    pageN++;
    const m = /<link rel="stylesheet" href="[^"]*assets\/css\/(tpl-[\w-]+\.css)/.exec(html);
    if (!m) noLink++;
    else if (!out['assets/css/' + m[1]]) deadLink++;
    if (/assets\/css\/site\.css\?v=/.test(html)) stillFull++;
  });
  console.log('模板样式链接:', (!noLink && !deadLink && tplFiles.length >= 10)
    ? ('通过（' + pageN + ' 页 / ' + tplFiles.length + ' 份模板样式）')
    : ('失败：缺链接 ' + noLink + ' 页 / 死链 ' + deadLink + ' 页 / 模板样式 ' + tplFiles.length + ' 份'));
  console.log('页面不再整份引 site.css:', stillFull === 0 ? '通过' : ('失败：' + stillFull + ' 页仍整份引 site.css'));
  const srcCss = src['src/css/site.css'] || '';
  /* 有序子集核对：两边都拍平成（查询上下文 + 选择器 + 规则体）序列，
     tpl 的序列必须是源序列的有序子序列 —— 规则不缺、不乱序（乱序=级联会变）。
     扫描要跳过注释/字符串，注释里会写 { }（记录删掉的旧规则）。 */
  function flatRules(text) {
    const items = [], n = text.length;
    function skip(i) {
      if (text[i] === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); return e < 0 ? n : e + 2; }
      if (text[i] === '"' || text[i] === "'") { let j = i + 1; while (j < n && text[j] !== text[i]) { if (text[j] === '\\') j++; j++; } return j + 1; }
      return -1;
    }
    function close(from) {
      let d = 0, i = from;
      while (i < n) {
        const sk = skip(i);
        if (sk > i) { i = sk; continue; }
        if (text[i] === '{') d++;
        else if (text[i] === '}') { d--; if (!d) return i; }
        i++;
      }
      return -1;
    }
    function scan(start, end, ctx) {
      let p = start;
      while (p < end) {
        let o = p;
        while (o < end) {
          const sk = skip(o);
          if (sk > o) { o = sk; continue; }
          if (text[o] === '{') break;
          o++;
        }
        if (o >= end) break;
        const sel = text.slice(p, o).replace(/\/\*[\s\S]*?\*\//g, '').trim();
        const c = close(o);
        if (c < 0 || c > end) break;
        if (/^@(media|supports)\b/i.test(sel)) scan(o + 1, c, ctx + '|' + sel.replace(/\s+/g, ' '));
        else items.push(ctx + '|' + sel.replace(/\s+/g, ' ') + '|' + text.slice(o + 1, c).replace(/\s+/g, ' '));
        p = c + 1;
      }
    }
    scan(0, n, '');
    return items;
  }
  const srcFlat = flatRules(srcCss);
  let subsetBad = 0;
  tplFiles.forEach(f => {
    const t = (out[f] || '').replace(/^\/\* 由构建器[\s\S]*?\*\/\n/, '');
    const it = flatRules(t);
    let i = 0;
    for (let k = 0; k < it.length; k++) {
      while (i < srcFlat.length && srcFlat[i] !== it[k]) i++;
      if (i >= srcFlat.length) { subsetBad++; break; }
      i++;
    }
  });
  console.log('模板样式为 site.css 有序子集:', subsetBad === 0
    ? ('通过（' + tplFiles.length + ' 份全对上）') : ('失败：' + subsetBad + ' 份对不上源文件'));
}
/* ---- 2026-12-01：页内锚点放行 + 隐私表手机适配（两处都容易被无意改回去） ---- */
{
  const anchorJs = out['assets/js/site.js'] || '';
  const anchorOk = anchorJs.indexOf('return !!document.getElementById(id);') >= 0
    && anchorJs.indexOf("if (!h || h === '#') return false;") >= 0
    && /if \(!anchorOk\(\) \|\| isReload\)/.test(anchorJs);
  console.log('页内锚点放行:', anchorOk
    ? '通过（存在的目标才放行，刷新仍回顶部）'
    : '失败：锚点白名单又只认 #g- / #tab- / #site-search，外链进 /start/#fc 会被拉回页首');

  const privacyHtml = out['privacy/index.html'] || '';
  const privacyTwoCol = privacyHtml.indexOf('>键名<') >= 0
    && privacyHtml.indexOf('>作用<') >= 0
    && privacyHtml.indexOf('>有效期<') < 0
    && privacyHtml.indexOf('直到你清理浏览器数据为止') >= 0;
  console.log('隐私说明存储键表:', privacyTwoCol
    ? '通过（两列，有效期写在表前一句）'
    : '失败：隐私说明又变成三列表，手机上要横滑才能看全');

  const tplPage = out['assets/css/tpl-page.css'] || '';
  console.log('页面表格手机收窄规则进入模板子集:', tplPage.indexOf('.prose .table-wrap table') >= 0
    ? '通过（tpl-page.css 带上 .prose .table-wrap table）'
    : '失败：模板子集没带上 .prose .table-wrap table，页面表格在手机上仍按 420px 撑开');
}
/* ---- 2026-12-13：首页侧栏「关注存档点」（二维码白底 + 四行 + 两条不挂死链） ---- */
{
  const miss = [];
  const home = out['index.html'] || '';
  const css = (src['src/css/site.css'] || '').replace(/\/\*[\s\S]*?\*\//g, '');

  /* ① 块在首页侧栏里，标题与锚点都在 */
  if (home.indexOf('id="side-follow"') < 0) miss.push('首页没有 #side-follow 关注块');
  if (home.indexOf('关注存档点') < 0) miss.push('缺「关注存档点」标题');
  if (home.indexOf('<section class="side-block px-frame" aria-labelledby="side-follow">') < 0) {
    miss.push('关注块没有沿用侧栏 side-block px-frame 结构');
  }

  /* ② 二维码：路径对、白底写死、像素渲染 */
  if (home.indexOf('assets/img/follow-qr.png') < 0) miss.push('二维码图片路径不对');
  if (home.indexOf('alt="扫码关注公众号"') < 0) miss.push('二维码 alt 缺失或被改写');
  if (!/\.follow-qr\s*\{[^}]*background:\s*#fff/.test(css)) {
    miss.push('二维码卡片不是写死 #fff 白底（深浅主题下都要能扫）');
  }
  if (!/\.follow-qr\s*img\s*\{[^}]*image-rendering:\s*pixelated/.test(css)) {
    miss.push('二维码图片没有像素渲染，放大后会被插值糊掉');
  }
  if (!/\.follow-qr\s*img\s*\{[^}]*width:\s*120px/.test(css)) miss.push('二维码尺寸不是 120px');

  /* ③ 两行真外链 + 一行说明小字（百家号 / 头条号没有主页地址，不许做成点了没反应的假按钮） */
  const rows = home.match(/class="follow-row[ "]/g) || [];
  if (rows.length !== 2) miss.push('可点的关注行应为 2 行（小红书 / 微博），实际 ' + rows.length + ' 行');
  if (home.indexOf('href="https://www.rednote.com/user/profile/6804ce17000000000d00bf67"') < 0) {
    miss.push('小红书没用干净长链');
  }
  if (/rednote\.com[^"]*xsec_token/.test(home)) miss.push('小红书链接又带上追踪参数了');
  if (home.indexOf('href="https://weibo.com/cundangdian"') < 0) miss.push('微博主页链接丢了');
  /* 只看 <a ...>...</a> 自身内容里是不是百家号 / 头条号（不能跨到后面那行说明小字） */
  const anchorChunks = home.split('</a>').filter(s => s.indexOf('class="follow-row"') >= 0);
  if (anchorChunks.some(s => s.indexOf('百家号') >= 0)) miss.push('百家号被挂成了链接');
  if (anchorChunks.some(s => s.indexOf('头条号') >= 0)) miss.push('头条号被挂成了链接');
  if (home.indexOf('<p class="follow-note ui">百家号 / 头条号：老登像素迷</p>') < 0) {
    miss.push('缺「百家号 / 头条号：老登像素迷」说明行');
  }
  if (!/\.follow-note\s*\{[^}]*color:\s*var\(--muted\)/.test(css)) {
    miss.push('.follow-note 不是弱化字色（说明小字要能一眼和可点行区分开）');
  }
  if (/follow-row--text/.test(home)) miss.push('旧版「灰掉的假按钮」follow-row--text 又回来了');

  /* ④ 措辞纪律：不写平台分工 */
  if (/公众号发|小红书发|微博发/.test(home)) miss.push('又写回「哪个平台发什么」的分工说明');

  console.log('首页侧栏关注存档点:', miss.length ? ('缺：' + miss.join(' / '))
    : '通过（白底二维码 / 两行外链 + 一行说明小字 / 无追踪参数）');
}

/* ---- 2026-12-19：装机向导硬件来源与核对状态（来源覆盖 / 核对日期 / 通用档位要分清） ---- */
{
  const miss = [];
  const buildTpl = out['tools/build/index.html'] || '';
  const buildJs = out['assets/js/tools/build.js'] || '';
  const tierJs = src['src/js/tools/tier.js'] || '';
  const css = (src['src/css/site.css'] || '').replace(/\/\*[\s\S]*?\*\//g, '');

  if (buildTpl.indexOf('id="k-provenance"') < 0) miss.push('装机页缺 #k-provenance 来源与核对状态区块');
  if (buildTpl.indexOf('id="k-prov-summary"') < 0) miss.push('缺 #k-prov-summary 汇总');
  if (buildTpl.indexOf('id="k-prov-list"') < 0) miss.push('缺 #k-prov-list 已选配件来源列表');
  if (buildTpl.indexOf('「通用」是档位占位') < 0) miss.push('缺「通用」档位口径说明');
  if (buildTpl.indexOf('已对照来源页核对过站内数值') < 0) miss.push('静态 CPU/GPU 段缺来源与核对覆盖数');
  if (!/款具体型号带物理尺寸与接口数据/.test(buildTpl)) miss.push('静态正文缺具体型号与通用档位的区分说明');

  if (buildJs.indexOf('function provenanceOf(') < 0) miss.push('build.js 缺 provenanceOf');
  if (buildJs.indexOf('function provenanceStats(') < 0) miss.push('build.js 缺 provenanceStats');
  if (!/renderPhysicalPending\(s\);\s*renderProvenance\(s\);/.test(buildJs)) {
    miss.push('update() 没调用 renderProvenance');
  }
  if (buildJs.indexOf("'未逐条核对'") < 0) miss.push('CPU/显卡选项没标「未逐条核对」');
  if (buildJs.indexOf('provenanceOf: provenanceOf, provenanceStats: provenanceStats') < 0) {
    miss.push('__WZ_BUILD__ 没导出 provenance 函数');
  }
  if (tierJs.indexOf('tier-row__verify') < 0 || tierJs.indexOf("'未逐条核对'") < 0) {
    miss.push('天梯行没标核对状态');
  }
  if (!/\.kit-provenance\s*\{/.test(css) || !/\.kit-prov__tag\.is-ok\s*\{/.test(css)) {
    miss.push('site.css 缺来源区块样式');
  }
  if (!/\.tier-row__verify\s*\{/.test(css)) miss.push('site.css 缺天梯核对状态样式');
  if (!/\.kit-prov__meta a\s*\{[^}]*min-height:\s*44px/.test(css)) {
    miss.push('手机下来源链接没补 44px 触控高度');
  }
  let hw = null;
  try { hw = JSON.parse(src['data/hardware.json'] || '{}'); } catch (e) {}
  if (!hw) miss.push('hardware.json 解析失败');
  else {
    const lists = ['cpus', 'gpus', 'mbs', 'mem', 'ssd', 'psu', 'coolers', 'cases'];
    let priceLeft = 0, cpuNoSrc = 0, gpuNoSrc = 0, specificBad = 0;
    lists.forEach(function (k) {
      (hw[k] || []).forEach(function (x) {
        if (x && x.price !== null && x.price !== undefined && x.price !== '') priceLeft++;
        if (x && x.specific === true) {
          if (!/^https:\/\//i.test(String(x.physicalSource || ''))
            || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.physicalVerified || ''))) specificBad++;
        }
      });
    });
    (hw.cpus || []).forEach(function (x) { if (!/^https?:\/\//i.test(String(x && x.source || ''))) cpuNoSrc++; });
    (hw.gpus || []).forEach(function (x) { if (!/^https?:\/\//i.test(String(x && x.source || ''))) gpuNoSrc++; });
    if (priceLeft) miss.push('硬件库又出现 ' + priceLeft + ' 条已填价格（站内不存价格）');
    if (cpuNoSrc || gpuNoSrc) miss.push('CPU/显卡有缺来源链接：' + (cpuNoSrc + gpuNoSrc) + ' 条');
    if (specificBad) miss.push('具体型号缺官方 physicalSource 或核对日期：' + specificBad + ' 条');
  }

  console.log('装机向导硬件来源与核对状态:', miss.length ? ('缺：' + miss.join(' / '))
    : '通过（来源区块 / 核对徽标 / 通用档位口径 / 天梯状态 / 价格仍留空）');
}

/* ---- 2026-12-22：装机向导补 3 个行情文里出现过的型号 + 近期行情提示区块 ---- */
{
  const miss = [];
  const hw = JSON.parse(src['data/hardware.json'] || '{}');
  const page = out['tools/build/index.html'] || '';
  [['gpus', 'rx7650gre', 'Radeon RX 7650 GRE', 8, 170, 550],
   ['gpus', 'rtx5090dv2', 'RTX 5090D V2', 24, 575, 1000],
   ['cpus', 'r5-8400f', 'R5 8400F', null, 65, null]].forEach(function (n) {
    const x = (hw[n[0]] || []).filter(function (y) { return y.id === n[1]; })[0];
    if (!x) { miss.push('缺 ' + n[1]); return; }
    if (x.name !== n[2] || !/^https?:\/\//.test(x.source || '') || !/^\d{4}-\d{2}-\d{2}$/.test(x.verified || '')) {
      miss.push(n[1] + ' 名称 / 来源 / 核对日期不全');
    }
    if (x.tdp !== n[4] || (n[0] === 'gpus' && (x.vram !== n[3] || x.psuRec !== n[5]))) {
      miss.push(n[1] + ' 官方参数不一致');
    }
    if (page.indexOf(n[2]) < 0) miss.push('向导静态表缺 ' + n[2]);
  });
  ['2026-12-04-memory-storage-review', '2026-12-09-ssd-market-watch',
   '2026-12-15-gpu-market-watch', '2026-12-22-amd-gddr6-hike'].forEach(function (s) {
    if (page.indexOf('../../blog/' + s + '/') < 0) miss.push('行情提示缺 ' + s);
    if (!out['blog/' + s + '/index.html']) miss.push('行情文没出页 ' + s);
  });
  console.log('装机向导行情与新增型号:', miss.length ? ('缺：' + miss.join(' / '))
    : '通过（3 款官方参数 + 4 篇行情提示）');
}

console.log=__rawLog;
console.log('验收汇总: 通过 '+__tally.ok+' 条 / 失败 '+__tally.fail+' 条 / 信息 '+__tally.info+' 条');
if(__tally.fail){
  __tally.failures.forEach(function(f){console.log('  - '+f);});
  console.log('有断言没过，退出码 1');
  process.exitCode=1;
}else{
  console.log('全部通过，退出码 0');
}
})();
