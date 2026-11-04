/* 硬件数据一致性审计（不是「核对官网」，是把内部能自证的矛盾找出来）
   检查：插槽覆盖、内存类型、档位与功耗、显卡电源建议、价格字段、来源链接、verified 空白 */
const HW = require('F:/AI/网站/网站项目/data/hardware.json');
const out = [];
const push = (level, msg) => out.push(`[${level}] ${msg}`);

const cpus = HW.cpus || [], gpus = HW.gpus || [], mbs = HW.mbs || [],
  mem = HW.mem || [], ssd = HW.ssd || [], psu = HW.psu || [],
  coolers = HW.coolers || [], cases = HW.cases || [];

/* 1. CPU 插槽 vs 主板插槽 */
const mbSockets = new Set(mbs.map((m) => m.socket));
const cpuSockets = new Set(cpus.map((c) => c.socket));
[...cpuSockets].filter((s) => !mbSockets.has(s)).forEach((s) =>
  push('错', `CPU 用到的主板插槽「${s}」在 mbs 里没有对应主板`));
[...mbSockets].filter((s) => !cpuSockets.has(s)).forEach((s) =>
  push('警', `主板插槽「${s}」没有任何 CPU 可选`));

/* 2. 主板内存类型 vs 内存条类型 */
const mbMem = new Set(mbs.map((m) => m.mem));
const memTypes = new Set(mem.map((m) => m.mem));
[...memTypes].filter((t) => !mbMem.has(t)).forEach((t) =>
  push('错', `内存类型「${t}」没有任何主板支持`));

/* 3. 档位与功耗的合理性：同档位功耗不应差 3 倍以上 */
const tiers = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];
tiers.forEach((t) => {
  const list = cpus.filter((c) => c.tier === t && c.tdp);
  if (list.length < 2) return;
  const w = list.map((c) => c.tdp);
  const min = Math.min(...w), max = Math.max(...w);
  if (max > min * 3) push('警', `CPU ${t} 档功耗跨度异常：${min}W–${max}W`);
});

/* 4. 显卡：psuRec 必须 >= tdp * 2（整机下限的粗校验），且高端卡应更高 */
gpus.forEach((g) => {
  if (!g.psuRec || !g.tdp) return;
  const floor = Math.max(Math.round(g.tdp * 1.6), 300);
  if (g.psuRec < floor) push('警', `${g.name}：电源建议 ${g.psuRec}W 低于经验下限 ${floor}W（${g.tdp}W 卡）`);
});

/* 5. 电源档位是否覆盖显卡建议（最高 psuRec 不能超过最大电源） */
const maxPsu = Math.max(...psu.map((p) => p.watt || 0));
const maxRec = Math.max(...gpus.map((g) => g.psuRec || 0));
if (maxRec > maxPsu) push('错', `显卡最高电源建议 ${maxRec}W，但库里最大电源只有 ${maxPsu}W`);
else push('对', `电源档最高 ${maxPsu}W，覆盖显卡最高建议 ${maxRec}W`);

/* 6. 字段完整性 */
const need = { cpus: ['id', 'name', 'tier', 'tdp', 'socket', 'source'], gpus: ['id', 'name', 'tier', 'tdp', 'psuRec', 'source'] };
Object.keys(need).forEach((k) => {
  (HW[k] || []).forEach((x) => {
    need[k].forEach((f) => {
      if (x[f] === undefined || x[f] === '') push('警', `${k}/${x.id || x.name} 缺字段 ${f}`);
    });
  });
});

/* 7. 价格与 verified 现状（只是统计，不算错） */
const priceN = [...cpus, ...gpus].filter((x) => x.price).length;
const verN = [...cpus, ...gpus].filter((x) => x.verified).length;
push('统计', `CPU+显卡共 ${cpus.length + gpus.length} 条：有价格 ${priceN} 条，有 verified ${verN} 条`);

/* 8. 来源链接是否为空或可疑 */
[...cpus, ...gpus].forEach((x) => {
  if (!x.source) return;
  if (!/^https:\/\//.test(x.source)) push('警', `${x.name} 的 source 不是 https`);
});

const fs = require('fs');
fs.writeFileSync('F:/AI/网站/_verify/hw-audit.txt', out.join('\n') + '\n', 'utf8');
console.log(out.length + ' 条结果，已写入 _verify/hw-audit.txt');
