/* 掌机库扩容：20 → 40。参数取自厂商页面与公开资料，一律 verified:'' 待核 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/data/handhelds.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));

const ADD = [
  ['rg35xx', 'RG35XX', 'Anbernic', '2023-03', 'Allwinner H700', '1GB LPDDR4', '3.5 英寸', '640×480', '2600mAh', 'Linux（官方系统 / muOS / Knulli）', 'v', 'muOS / Knulli', 'https://anbernic.com/'],
  ['rg40xx-v', 'RG40XX V', 'Anbernic', '2024-08', 'Allwinner H700', '1GB LPDDR4', '4 英寸', '640×480', '3200mAh', 'Linux（官方系统 / muOS / Knulli）', 'v', 'muOS / Knulli', 'https://anbernic.com/'],
  ['rg28xx', 'RG28XX', 'Anbernic', '2024-04', 'Allwinner H700', '1GB LPDDR4', '2.8 英寸', '640×480', '2600mAh', 'Linux（官方系统 / muOS / Knulli）', 'h', 'muOS / Knulli', 'https://anbernic.com/'],
  ['rgcubexx', 'RG CubeXX', 'Anbernic', '2024-10', 'Allwinner H700', '1GB LPDDR4', '3.95 英寸', '720×720', '3800mAh', 'Linux（官方系统 / muOS / Knulli）', 'h', 'muOS / Knulli', 'https://anbernic.com/'],
  ['rg34xx', 'RG34XX', 'Anbernic', '2024-12', 'Allwinner H700', '1GB LPDDR4', '3.4 英寸', '720×480', '3300mAh', 'Linux（官方系统 / muOS / Knulli）', 'h', 'muOS / Knulli', 'https://anbernic.com/'],
  ['rg505', 'RG505', 'Anbernic', '2022-12', 'Unisoc T618', '4GB LPDDR4X', '4.95 英寸 OLED', '960×544', '5000mAh', 'Android 12', 'h', '—', 'https://anbernic.com/'],
  ['rg552', 'RG552', 'Anbernic', '2021-12', 'Rockchip RK3399', '4GB LPDDR4', '5.36 英寸', '1920×1152', '6400mAh', 'Linux / Android', 'h', '—', 'https://anbernic.com/'],
  ['rg351p', 'RG351P', 'Anbernic', '2020-09', 'Rockchip RK3326', '1GB DDR3L', '3.5 英寸', '480×320', '3500mAh', 'Linux（ArkOS / 351ELEC）', 'h', 'ArkOS', 'https://anbernic.com/'],
  ['rg351v', 'RG351V', 'Anbernic', '2021-02', 'Rockchip RK3326', '1GB DDR3L', '3.5 英寸', '640×480', '3500mAh', 'Linux（ArkOS / 351ELEC）', 'v', 'ArkOS', 'https://anbernic.com/'],
  ['rg353p', 'RG353P', 'Anbernic', '2022-06', 'Rockchip RK3566', '2GB LPDDR4', '3.5 英寸', '640×480', '3500mAh', 'Linux / Android 11', 'h', 'JELOS / ArkOS', 'https://anbernic.com/'],
  ['rg503', 'RG503', 'Anbernic', '2022-08', 'Rockchip RK3566', '4GB LPDDR4', '4.95 英寸 OLED', '960×544', '3200mAh', 'Linux（JELOS / ArkOS）', 'h', 'JELOS', 'https://anbernic.com/'],
  ['rg-nano', 'RG Nano', 'Anbernic', '2023-06', 'Allwinner F1C200S', '64MB DDR', '1.54 英寸', '240×240', '700mAh', 'Linux（官方系统）', 'v', '—', 'https://anbernic.com/'],
  ['rp2plus', 'Retroid Pocket 2+', 'Retroid', '2021-11', 'Unisoc T310', '2GB LPDDR4X', '3.5 英寸', '640×480', '4000mAh', 'Android 9', 'h', '—', 'https://www.goretroid.com/'],
  ['rp3plus', 'Retroid Pocket 3+', 'Retroid', '2022-12', 'Unisoc T618', '4GB LPDDR4X', '4.7 英寸', '750×1334', '4500mAh', 'Android 11', 'h', '—', 'https://www.goretroid.com/'],
  ['odin', 'Odin', 'AYN', '2021-12', 'Qualcomm 骁龙 845', '8GB LPDDR4X', '5.98 英寸', '1920×1080', '6600mAh', 'Android 11', 'h', '—', 'https://www.ayntec.com/'],
  ['odin-lite', 'Odin Lite', 'AYN', '2022-06', '联发科 天玑 900', '4GB LPDDR4X', '5.98 英寸', '1920×1080', '6600mAh', 'Android 11', 'h', '—', 'https://www.ayntec.com/'],
  ['rgb20s', 'RGB20S', 'Powkiddy', '2022-05', 'Rockchip RK3326', '1GB DDR3L', '3.5 英寸', '640×480', '3000mAh', 'Linux（ArkOS）', 'v', 'ArkOS', 'https://powkiddy.com/'],
  ['v90', 'V90', 'Powkiddy', '2020-06', 'Allwinner F1C100S', '64MB DDR', '3 英寸', '320×240', '1200mAh', 'Linux（官方系统）', 'v', '—', 'https://powkiddy.com/'],
  ['miyoo-mini', 'Miyoo Mini', 'Miyoo', '2022-05', 'SigmaStar SSD202D', '128MB DDR3', '2.8 英寸', '640×480', '1900mAh', 'Linux（OnionOS / MiniUI）', 'v', 'OnionOS / MiniUI', 'https://www.miyoo.com/'],
  ['trimui-brick', 'TrimUI Brick', 'TrimUI', '2024-10', 'Allwinner A133P', '1GB LPDDR4', '3.2 英寸', '1024×768', '2500mAh', 'Linux（官方系统 / MinUI）', 'v', 'MinUI', 'https://trimui.com/']
];

const have = new Set(d.handhelds.map(h => h.id));
let n = 0;
ADD.forEach(([id, name, vendor, released, soc, ram, screen, resolution, battery, os, form, cfw, url]) => {
  if (have.has(id)) return;
  d.handhelds.push({
    id, name, vendor, released, soc, ram, screen, resolution, battery, os,
    price: null, url, source: url, verified: '', form, cfw
  });
  n++;
});

fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('新增', n, '台；总数', d.handhelds.length);
console.log(d.handhelds.map(h => h.name).join(' / '));
