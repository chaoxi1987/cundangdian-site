/* 一次性：给 10 台掌机补 form（机身形态）与 note（一句判断，只引用本站表里的数） */
const fs = require('fs');
const p = 'data/handhelds.json';
const db = JSON.parse(fs.readFileSync(p, 'utf8'));

const EXTRA = {
  'rg35xx-plus': {
    form: 'v',
    note: '3.5 寸 4:3、229 PPI，H700 + 1GB 跑 PS1 及以下；固件选择最多，入门价位的默认答案。'
  },
  'rg35xx-h': {
    form: 'h',
    note: '同屏同芯的横版机，多了摇杆位；想要手感选它，代价是比 Plus 大一圈。'
  },
  'rg405m': {
    form: 'h',
    note: '4 寸 4:3、400 PPI，T618 能摸到部分 PS2/GC；安卓掌机里便宜，短板是系统。'
  },
  'rg556': {
    form: 'h',
    note: '5.48 寸 AMOLED 1080p、402 PPI，T820 + 8GB；安卓掌机里性价比高，机身也明显更大。'
  },
  'miyoo-mini-plus': {
    form: 'v',
    note: '3.5 寸竖版口袋机，SSD202D + 128MB 只到 PS1；胜在小、便宜、Onion OS 好用。'
  },
  'rp4-pro': {
    form: 'h',
    note: '4.7 寸 16:9，天玑 1100 + 8GB；能跑一部分 PS2/GC/Wii，安卓生态成熟。'
  },
  'rp5': {
    form: 'h',
    note: '5.5 寸 AMOLED 1080p、400 PPI，骁龙 865 + 8GB；这一代里性能靠前，但芯片已不算新。'
  },
  'odin2': {
    form: 'h',
    note: '6 寸 1080p，骁龙 8 Gen 2 + 8/12GB，8000mAh 全库最大；更像小平板。'
  },
  'odin2-mini': {
    form: 'h',
    note: '5 寸 1080p、441 PPI 全库最高；旗舰芯片塞进小机身，散热是代价。'
  },
  'rgb30': {
    form: 'v',
    note: '4 寸 720×720 正方屏，1:1 玩 GB/GBC 不用拉伸；RK3566 性能一般。'
  }
};

let n = 0;
db.handhelds.forEach(h => {
  const e = EXTRA[h.id];
  if (!e) return;
  h.form = e.form;
  h.note = e.note;
  n++;
});

fs.writeFileSync(p, JSON.stringify(db, null, 2) + '\n', 'utf8');
console.log('updated', n);
db.handhelds.forEach(h => console.log(h.id, h.form, '|', (h.note || '').slice(0, 18)));
