const fs = await import('node:fs/promises');
const path = await import('node:path');

const goalName = 'verify hardware expansion and manual-only budget 20261125';
const existing = (await listTaskSpaces()).find((space) => space.name === goalName);
const task = existing ? await taskSpace(existing.id) : await taskSpace(goalName);
const page = task.page('p1');
const outDir = 'F:/AI/网站/网站项目/_verify/previews/hardware-expansion-20261125';
const base = 'http://127.0.0.1:8775/tools/build/';

async function setViewport(width, height) {
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 700,
  });
}

async function ready() {
  await page.waitForFunction(() => window.HW_DATA && document.querySelectorAll('#k-cpu option').length > 50, undefined, { timeout: 20000 });
}

async function budgetState() {
  return page.evaluate(() => {
    const doc = document;
    const rows = [...doc.querySelectorAll('#b-out tbody tr')].map((tr) => ({
      cells: [...tr.querySelectorAll('th,td')].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()),
    }));
    return {
      use: doc.getElementById('b-use').value,
      useLabel: doc.getElementById('b-use').selectedOptions[0]?.textContent.trim(),
      budget: doc.getElementById('b-budget').value,
      headers: [...doc.querySelectorAll('#b-out thead th')].map((th) => th.textContent.trim()),
      rows,
      text: doc.getElementById('b-out').textContent.replace(/\s+/g, ' ').trim(),
      buttons: [...doc.querySelectorAll('#b-out button')].map((button) => button.textContent.trim()),
      hasCarry: !!doc.querySelector('[data-wz-carry]'),
    };
  });
}

async function selectedParts() {
  return page.evaluate(() => {
    const ids = ['k-cpu', 'k-gpu', 'k-mb', 'k-mem', 'k-ssd', 'k-psu', 'k-cooler', 'k-case'];
    return ids.map((id) => {
      const select = document.getElementById(id);
      return { id, value: select.value, label: select.selectedOptions[0]?.textContent.trim() };
    });
  });
}

await setViewport(1440, 1000);
await page.goto(base + '#b=6000-aaa-0', { timeout: 30000 });
await ready();

const budgetInitial = await budgetState();
const noAutoPreset = await selectedParts();
await page.evaluate(() => document.querySelector('.wz-quick__item[data-wz-go="1"]').click());
await page.waitForFunction(() => document.getElementById('wz-1')?.open, undefined, { timeout: 10000 });
await page.click('loc=css:#b-out button[data-wz-go="2"]');
await page.waitForFunction(() => document.getElementById('wz-2')?.open, undefined, { timeout: 10000 });
const afterGoManual = await selectedParts();
const manualStep = await page.evaluate(() => ({
  step2Open: document.getElementById('wz-2').open,
  step1Open: document.getElementById('wz-1').open,
  hash: location.hash,
}));

const templates = [];
for (const key of ['esports', 'aaa', 'office', 'retro', 'ai', 'budget']) {
  const state = await page.evaluate((use) => {
    const select = document.getElementById('b-use');
    select.value = use;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const rows = [...document.querySelectorAll('#b-out tbody tr')].map((tr) => ({
      label: tr.querySelector('th')?.textContent.trim(),
      text: tr.textContent.replace(/\s+/g, ' ').trim(),
    }));
    return {
      use,
      headers: [...document.querySelectorAll('#b-out thead th')].map((th) => th.textContent.trim()),
      rows,
      text: document.getElementById('b-out').textContent,
      buttons: [...document.querySelectorAll('#b-out button')].map((button) => button.textContent.trim()),
      hasCarry: !!document.querySelector('[data-wz-carry]'),
      forbidden: /自动配一套|按这个预算配一套|CPU.{0,8}档位|32GB|16GB|推荐容量/.test(document.getElementById('b-out').textContent),
    };
  }, key);
  templates.push(state);
}
await page.evaluate(() => {
  document.querySelector('.wz-quick__item[data-wz-go="1"]').click();
  const select = document.getElementById('b-use');
  select.value = 'aaa';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  const table = document.getElementById('b-out').querySelector('table');
  table.scrollIntoView({ block: 'center', behavior: 'instant' });
});
await page.screenshot({ path: path.join(outDir, 'budget-manual-desktop.png') });

await page.click('loc=css:#b-out button[data-wz-go="2"]');
await page.waitForFunction(() => document.getElementById('wz-2')?.open, undefined, { timeout: 10000 });
await page.evaluate(() => {
  const values = {
    'k-name': '手动验收配置',
    'k-cpu': 'r5-9600',
    'k-gpu': 'arc-b570',
    'k-mb': 'b650m',
    'k-mem': 'd5-8x2-5600',
    'k-ssd': 'nv4-1t',
    'k-psu': 'p650',
    'k-cooler': 'air-single',
    'k-case': 'matx',
    'k-price-cpu': '1200',
    'k-price-gpu': '1800',
    'k-price-mb': '900',
    'k-price-mem': '700',
    'k-price-ssd': '500',
    'k-price-psu': '400',
    'k-price-cooler': '100',
    'k-price-case': '200',
  };
  for (const [id, value] of Object.entries(values)) {
    const input = document.getElementById(id);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.getElementById('k-preview').scrollIntoView({ block: 'center', behavior: 'instant' });
});
await page.waitForFunction(() => !document.querySelector('#k-badges .tool-badge--bad'), undefined, { timeout: 10000 });
const manualBuild = await page.evaluate(() => ({
  selected: ['k-cpu', 'k-gpu', 'k-mb', 'k-mem', 'k-ssd', 'k-psu', 'k-cooler', 'k-case'].map((id) => {
    const select = document.getElementById(id);
    return { id, value: select.value, text: select.selectedOptions[0]?.textContent.trim() };
  }),
  name: document.getElementById('k-name').value,
  prices: [...document.querySelectorAll('[id^="k-price-"]')].map((input) => Number(input.value)),
  badges: [...document.querySelectorAll('#k-badges .tool-badge')].map((badge) => ({
    cls: badge.className,
    text: badge.textContent.trim(),
  })),
  badCount: document.querySelectorAll('#k-badges .tool-badge--bad').length,
  hash: location.hash,
  previewReady: document.getElementById('k-preview').src.startsWith('data:image/png'),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));
await page.screenshot({ path: path.join(outDir, 'budget-manual-build-desktop.png') });

const savedHash = manualBuild.hash;
await page.goto(base, { timeout: 30000 });
await ready();
const cleanVisit = await selectedParts();
await page.goto(base + savedHash, { timeout: 30000 });
await page.reload({ timeout: 30000 });
await ready();
const restored = await page.evaluate(() => ({
  name: document.getElementById('k-name').value,
  selected: ['k-cpu', 'k-gpu', 'k-mb', 'k-mem', 'k-ssd', 'k-psu', 'k-cooler', 'k-case'].map((id) => document.getElementById(id).value),
  prices: [...document.querySelectorAll('[id^="k-price-"]')].map((input) => input.value),
}));

await page.goto(base + '#b=6000-aaa-0', { timeout: 30000 });
await page.reload({ timeout: 30000 });
await ready();
const budgetHashNoCarry = await selectedParts();

await page.evaluate(() => {
  const select = document.getElementById('b-use');
  select.value = 'budget';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector('#wz-1 > summary').click();
});
const budgetTemplateManual = await page.evaluate(() => ({
  selected: ['k-cpu', 'k-gpu'].map((id) => document.getElementById(id).value),
  use: document.getElementById('b-use').value,
  rows: [...document.querySelectorAll('#b-out tbody tr')].map((tr) => tr.textContent.replace(/\s+/g, ' ').trim()),
}));

const publicCopy = {};
for (const [name, url] of Object.entries({
  tools: 'http://127.0.0.1:8775/tools/',
  hardware: 'http://127.0.0.1:8775/c/hardware/',
  article: 'http://127.0.0.1:8775/blog/2026-11-22-budget-pc-1000/',
})) {
  const response = await fetch(url);
  const html = await response.text();
  const positiveClaims = html.replace(/不再自动猜型号或容量/g, '').replace(/不按金额自动猜型号或容量/g, '');
  publicCopy[name] = {
    status: response.status,
    autoClaim: /按预算自动配一套|按这个预算配一套|自动猜型号|自动配一套/.test(positiveClaims),
  };
}

await setViewport(390, 844);
await page.goto(base, { timeout: 30000 });
await ready();
await page.evaluate(() => {
  const select = document.getElementById('b-use');
  select.value = 'aaa';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  document.getElementById('wz-1').scrollIntoView({ block: 'start', behavior: 'instant' });
});
const mobile = await page.evaluate(() => ({
  innerWidth: window.innerWidth,
  clientWidth: document.documentElement.clientWidth,
  scrollWidth: document.documentElement.scrollWidth,
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  tableWidth: document.getElementById('b-out').querySelector('table').getBoundingClientRect().width,
  headers: [...document.querySelectorAll('#b-out thead th')].map((th) => th.textContent.trim()),
  text: document.getElementById('b-out').textContent.replace(/\s+/g, ' ').trim(),
}));
await page.screenshot({ path: path.join(outDir, 'budget-manual-mobile.png') });

await setViewport(1440, 1000);
await page.goto('http://127.0.0.1:8776/admin.html', { timeout: 30000 });
await page.waitForFunction(() => window.ADM && window.ADM.tabs?.data, undefined, { timeout: 20000 });
const admin = await page.evaluate(async () => {
  const hardware = await (await fetch('/data/hardware.json')).json();
  ADM.data.hardware = hardware;
  document.getElementById('lock').hidden = true;
  ADM.switchTab('data');
  const findRow = (key, name) => [...document.querySelectorAll(`#dataHw tr[data-k="${key}"]`)].find((tr) => tr.querySelector('[data-p="name"]').value === name);
  const cpuRow = findRow('cpus', '锐龙 7 5700G');
  const gpuRow = findRow('gpus', 'Arc B570');
  const maxW = cpuRow.querySelector('[data-p="maxW"]');
  const igpu = cpuRow.querySelector('[data-p="igpu"]');
  const vram = gpuRow.querySelector('[data-p="vram"]');
  const initial = { maxW: maxW.value, igpu: igpu.checked, vram: vram.value };
  igpu.checked = false;
  igpu.dispatchEvent(new Event('input', { bubbles: true }));
  vram.value = '10';
  vram.dispatchEvent(new Event('input', { bubbles: true }));
  maxW.value = '';
  maxW.dispatchEvent(new Event('input', { bubbles: true }));
  return {
    cpuCount: document.querySelectorAll('#dataHw tr[data-k="cpus"]').length,
    gpuCount: document.querySelectorAll('#dataHw tr[data-k="gpus"]').length,
    budgetRows: document.querySelectorAll('#dataHw tr[data-bk]').length,
    budgetSums: [...document.querySelectorAll('#dataHw tr[data-bk] .sum')].map((cell) => cell.textContent),
    hasTierEditor: !!document.querySelector('[data-tier]'),
    hasSpecEditor: !!document.querySelector('[data-spec]'),
    hasMaxW: !!maxW,
    hasIgpu: !!igpu,
    hasVram: !!vram,
    initial,
    saved: {
      maxW: hardware.cpus.find((cpu) => cpu.name === '锐龙 7 5700G').maxW,
      igpu: hardware.cpus.find((cpu) => cpu.name === '锐龙 7 5700G').igpu,
      vram: hardware.gpus.find((gpu) => gpu.name === 'Arc B570').vram,
    },
  };
});
await page.screenshot({ path: path.join(outDir, 'budget-manual-admin.png') });

const report = {
  checkedAt: new Date().toISOString(),
  budgetInitial,
  noAutoPreset,
  afterGoManual,
  manualStep,
  templates,
  manualBuild,
  cleanVisit,
  restored,
  budgetHashNoCarry,
  budgetTemplateManual,
  publicCopy,
  mobile,
  admin,
  screenshots: [
    'budget-manual-desktop.png',
    'budget-manual-build-desktop.png',
    'budget-manual-mobile.png',
    'budget-manual-admin.png',
  ],
};
await fs.writeFile(path.join(outDir, 'budget-manual-browser-report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));
console.log('TASK_SPACE_ID=' + task.spaceId);
