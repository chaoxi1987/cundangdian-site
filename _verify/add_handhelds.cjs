/* 一次性：补 10 台常见开源掌机。参数取自厂商页面与公开资料，
   拿不准的电池/价格留空，页面上会显示「待核验」。 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/data/handhelds.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));
const has = id => d.handhelds.some(h => h.id === id);

const ADD = [
  { id: 'rg353v', name: 'RG353V', vendor: 'Anbernic', released: '2022-09', soc: 'Rockchip RK3566', ram: '2GB LPDDR4',
    screen: '3.5 英寸', resolution: '640×480', battery: '3200mAh', os: 'Android 11 / Linux 双系统',
    form: 'v', cfw: 'muOS / ArkOS', url: 'https://anbernic.com/' },
  { id: 'rg353m', name: 'RG353M', vendor: 'Anbernic', released: '2022-11', soc: 'Rockchip RK3566', ram: '2GB LPDDR4',
    screen: '3.5 英寸', resolution: '640×480', battery: '3500mAh', os: 'Android 11 / Linux 双系统',
    form: 'h', cfw: 'muOS / ArkOS', url: 'https://anbernic.com/' },
  { id: 'rg35xx-sp', name: 'RG35XX SP', vendor: 'Anbernic', released: '2024-05', soc: 'Allwinner H700', ram: '1GB LPDDR4',
    screen: '3.5 英寸', resolution: '640×480', battery: '3300mAh', os: 'Linux（官方系统 / muOS / Knulli）',
    form: 'v', cfw: 'muOS / Knulli', url: 'https://anbernic.com/' },
  { id: 'rg40xx-h', name: 'RG40XX H', vendor: 'Anbernic', released: '2024-07', soc: 'Allwinner H700', ram: '1GB LPDDR4',
    screen: '4 英寸', resolution: '640×480', battery: '3300mAh', os: 'Linux（官方系统 / muOS / Knulli）',
    form: 'h', cfw: 'muOS / Knulli', url: 'https://anbernic.com/' },
  { id: 'rgcube', name: 'RG Cube', vendor: 'Anbernic', released: '2024-06', soc: 'Unisoc T820', ram: '8GB LPDDR4X',
    screen: '3.95 英寸', resolution: '720×720', battery: '5200mAh', os: 'Android 13',
    form: 'h', cfw: '', url: 'https://anbernic.com/' },
  { id: 'rp4', name: 'Retroid Pocket 4', vendor: 'Retroid', released: '2024-01', soc: '联发科 天玑 900', ram: '8GB LPDDR4X',
    screen: '4.7 英寸', resolution: '750×1334', battery: '5000mAh', os: 'Android 13',
    form: 'h', cfw: '', url: 'https://www.goretroid.com/' },
  { id: 'rp-mini', name: 'Retroid Pocket Mini', vendor: 'Retroid', released: '2024-09', soc: '高通 骁龙 865', ram: '8GB LPDDR4X',
    screen: '3.7 英寸 AMOLED', resolution: '1280×960', battery: '5000mAh', os: 'Android 13',
    form: 'h', cfw: '', url: 'https://www.goretroid.com/' },
  { id: 'trimui-smart-pro', name: 'TrimUI Smart Pro', vendor: 'TrimUI', released: '2023-11', soc: 'Allwinner A133P', ram: '1GB LPDDR4',
    screen: '4.96 英寸', resolution: '1280×720', battery: '5000mAh', os: 'Linux（官方系统 / CrossMix）',
    form: 'h', cfw: 'CrossMix', url: 'https://trimui.com/' },
  { id: 'powkiddy-x55', name: 'Powkiddy X55', vendor: 'Powkiddy', released: '2023-05', soc: 'Rockchip RK3566', ram: '2GB LPDDR4',
    screen: '5.5 英寸', resolution: '1280×720', battery: '4000mAh', os: 'Android 11 / Linux 双系统',
    form: 'h', cfw: 'JELOS / ArkOS', url: 'https://powkiddy.com/' },
  { id: 'miyoo-mini', name: 'Miyoo Mini', vendor: 'Miyoo', released: '2022-06', soc: 'SigmaStar SSD202D', ram: '128MB',
    screen: '2.8 英寸', resolution: '640×480', battery: '1900mAh', os: 'Linux（官方系统 / OnionOS）',
    form: 'v', cfw: 'OnionOS', url: 'https://www.miyoo.com/' }
];

let n = 0;
ADD.forEach(x => {
  if (has(x.id)) return;
  d.handhelds.push({
    id: x.id, name: x.name, vendor: x.vendor, released: x.released, soc: x.soc, ram: x.ram,
    screen: x.screen, resolution: x.resolution, battery: x.battery, os: x.os, price: null,
    url: x.url, source: x.url, verified: '', form: x.form, cfw: x.cfw, img: ''
  });
  n++;
});
fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('新增', n, '台，共', d.handhelds.length, '台');
