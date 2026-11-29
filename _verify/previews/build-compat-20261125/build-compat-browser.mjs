import fs from 'node:fs/promises';
import path from 'node:path';

const goalName = 'verify build compatibility disabled options 20261125';
const existing = (await listTaskSpaces()).find((space) => space.name === goalName);
const task = existing ? await taskSpace(existing.id) : await taskSpace(goalName);
const page = task.page('p1');
const outDir = 'F:/AI/网站/网站项目/_verify/previews/build-compat-20261125';
const base = 'http://127.0.0.1:8775/tools/build/';
const tests = [];
const report = { startedAt: new Date().toISOString(), taskSpaceId: task.spaceId, tests };

function check(name, pass, details = {}) {
  tests.push({ ...details, name, pass: !!pass });
}

async function setViewport(width, height) {
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: width < 700,
  });
}

async function ready() {
  await page.waitForFunction(
    () => window.HW_DATA && document.querySelectorAll('#k-cpu option').length > 50,
    undefined,
    { timeout: 20000 },
  );
}

async function installHelpers() {
  await page.evaluate(() => {
    window.__compatTest = {
      reset() {
        const ids = ['k-cpu', 'k-gpu', 'k-mb', 'k-mem', 'k-ssd', 'k-psu', 'k-cooler', 'k-case'];
        for (const id of ids) {
          const input = document.getElementById(id);
          input.value = '';
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      },
      set(values) {
        for (const [part, value] of Object.entries(values)) {
          const input = document.getElementById('k-' + part);
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      },
      option(part, id) {
        const select = document.getElementById('k-' + part);
        const option = [...select.options].find((item) => item.value === id);
        return option ? {
          id, selected: option.selected, disabled: option.disabled,
          text: option.textContent.trim(), title: option.title,
          className: option.className,
        } : null;
      },
      blank(part) {
        return this.option(part, '');
      },
      selected() {
        return Object.fromEntries(['cpu', 'gpu', 'mb', 'mem', 'ssd', 'psu', 'cooler', 'case'].map((part) => {
          const select = document.getElementById('k-' + part);
          return [part, select.value];
        }));
      },
      disabledMap() {
        return Object.fromEntries(['cpu', 'gpu', 'mb', 'mem', 'ssd', 'psu', 'cooler', 'case'].map((part) => {
          const select = document.getElementById('k-' + part);
          return [part, [...select.options].filter((option) => option.value && option.disabled).map((option) => option.value)];
        }));
      },
      badges() {
        return [...document.querySelectorAll('#k-badges .tool-badge')].map((badge) => ({
          cls: badge.className, text: badge.textContent.trim(),
        }));
      },
      badText() {
        return [...document.querySelectorAll('#k-badges .tool-badge--bad')].map((badge) => badge.textContent.trim());
      },
    };
    window.__compatErrors = [];
    window.addEventListener('error', (event) => window.__compatErrors.push(String(event.message)));
  });
}

try {
  await setViewport(1440, 1000);
  await page.goto(base, { timeout: 30000 });
  await ready();
  await installHelpers();

  const initial = await page.evaluate(() => ({
    hash: location.hash,
    selected: window.__compatTest.selected(),
    blanks: ['cpu', 'gpu', 'mb', 'mem', 'ssd', 'psu', 'cooler', 'case'].map((part) => window.__compatTest.blank(part)),
    disabled: window.__compatTest.disabledMap(),
    resourceVersion: [...document.querySelectorAll('script[src],link[href]')].map((node) => node.src || node.href).find((url) => /site\.css/.test(url)),
  }));
  check('首次无 hash 不写地址栏且八项为空', initial.hash === '' && Object.values(initial.selected).every((value) => value === ''), initial);
  check('空选项始终可用，初始无误禁选', initial.blanks.every((option) => option && !option.disabled) && Object.values(initial.disabled).every((ids) => ids.length === 0), initial);

  const cpuFirst = await page.evaluate(() => {
    window.__compatTest.set({ cpu: 'i7-13700' });
    return {
      mb: ['a520m', 'a620m', 'h610m', 'b760m'].map((id) => window.__compatTest.option('mb', id)),
      cooler: ['air-low', 'air-single', 'air-down4', 'air-dual', 'aio240'].map((id) => window.__compatTest.option('cooler', id)),
      blankMb: window.__compatTest.blank('mb'),
    };
  });
  check('先选 CPU：错误插槽主板置灰，同插槽保留',
    cpuFirst.mb.find((x) => x.id === 'a520m').disabled &&
    cpuFirst.mb.find((x) => x.id === 'a620m').disabled &&
    !cpuFirst.mb.find((x) => x.id === 'h610m').disabled &&
    !cpuFirst.mb.find((x) => x.id === 'b760m').disabled, cpuFirst);
  check('先选 CPU：低于满载 75% 的散热置灰',
    cpuFirst.cooler.slice(0, 3).every((x) => x.disabled) &&
    !cpuFirst.cooler[3].disabled && !cpuFirst.cooler[4].disabled &&
    cpuFirst.cooler[0].text.includes('散热不足') && !!cpuFirst.cooler[0].title, cpuFirst);
  check('CPU 联动后主板「不选」仍可用', !cpuFirst.blankMb.disabled, cpuFirst.blankMb);

  const mbFirst = await page.evaluate(() => {
    window.__compatTest.reset();
    window.__compatTest.set({ mb: 'b760m' });
    return {
      cpu: ['r5-5600', 'r5-9600', 'i3-12100f', 'e5-2673v3'].map((id) => window.__compatTest.option('cpu', id)),
      mem: ['d4-8x2-3200', 'd5-8x2-5600', 'd3-8x2-1600'].map((id) => window.__compatTest.option('mem', id)),
      case: ['itx', 'matx', 'atx'].map((id) => window.__compatTest.option('case', id)),
      blanks: ['cpu', 'mem', 'case'].map((part) => window.__compatTest.blank(part)),
    };
  });
  check('先选主板：CPU 按插槽双向置灰',
    mbFirst.cpu[0].disabled && mbFirst.cpu[1].disabled && !mbFirst.cpu[2].disabled && mbFirst.cpu[3].disabled, mbFirst);
  check('DDR4 主板置灰 DDR5 / DDR3 内存',
    !mbFirst.mem[0].disabled && mbFirst.mem[1].disabled && mbFirst.mem[2].disabled && mbFirst.mem[1].text.includes('内存不符'), mbFirst);
  check('MATX 主板置灰 ITX 机箱，其余板型可选',
    mbFirst.case[0].disabled && !mbFirst.case[1].disabled && !mbFirst.case[2].disabled, mbFirst);
  check('主板联动后 CPU / 内存 / 机箱空选项仍可用', mbFirst.blanks.every((option) => !option.disabled), mbFirst.blanks);

  const ddr5 = await page.evaluate(() => {
    window.__compatTest.set({ mb: 'b760m-d5' });
    return ['d4-8x2-3200', 'd5-8x2-5600', 'd3-8x2-1600'].map((id) => window.__compatTest.option('mem', id));
  });
  check('DDR5 主板置灰 DDR4 / DDR3，DDR5 可选', ddr5[0].disabled && !ddr5[1].disabled && ddr5[2].disabled, ddr5);

  const formFactor = await page.evaluate(() => {
    window.__compatTest.set({ mb: 'b760' });
    const atxBoard = ['itx', 'matx', 'atx'].map((id) => window.__compatTest.option('case', id));
    window.__compatTest.reset();
    window.__compatTest.set({ case: 'matx' });
    const matxCase = ['b550', 'b760i-d5', 'b650m', 'b760'].map((id) => window.__compatTest.option('mb', id));
    window.__compatTest.reset();
    window.__compatTest.set({ case: 'itx' });
    const itxCase = ['b550i', 'b760i-d5', 'b760m', 'b760'].map((id) => window.__compatTest.option('mb', id));
    return { atxBoard, matxCase, itxCase };
  });
  check('ATX 主板置灰 ITX / MATX 机箱', formFactor.atxBoard[0].disabled && formFactor.atxBoard[1].disabled && !formFactor.atxBoard[2].disabled, formFactor);
  check('先选 MATX 机箱反向置灰 ATX 主板，ITX / MATX 可选',
    formFactor.matxCase[0].disabled && !formFactor.matxCase[1].disabled && !formFactor.matxCase[2].disabled && formFactor.matxCase[3].disabled, formFactor);
  check('先选 ITX 机箱只允许 ITX 主板',
    !formFactor.itxCase[0].disabled && !formFactor.itxCase[1].disabled && formFactor.itxCase[2].disabled && formFactor.itxCase[3].disabled, formFactor);

  const order = await page.evaluate(() => {
    window.__compatTest.reset();
    window.__compatTest.set({ cpu: 'i5-13400f' });
    window.__compatTest.set({ mb: 'h610m-d5' });
    const cpuThenMb = { selected: window.__compatTest.selected(), disabled: window.__compatTest.disabledMap() };
    window.__compatTest.reset();
    window.__compatTest.set({ mb: 'h610m-d5' });
    window.__compatTest.set({ cpu: 'i5-13400f' });
    const mbThenCpu = { selected: window.__compatTest.selected(), disabled: window.__compatTest.disabledMap() };
    return { cpuThenMb, mbThenCpu };
  });
  check('选择顺序不影响最终联动结果', JSON.stringify(order.cpuThenMb) === JSON.stringify(order.mbThenCpu), order);

  const oldPlatform = await page.evaluate(() => {
    window.__compatTest.reset();
    window.__compatTest.set({ cpu: 'e5-2673v3', gpu: 'gtx1060-6g', mb: 'x99-d3', mem: 'd3-8x2-1600', cooler: 'air-dual', psu: 'p500', case: 'atx' });
    return {
      pair: ['cpu', 'mb', 'mem'].map((part) => window.__compatTest.option(part, window.__compatTest.selected()[part])),
      bad: window.__compatTest.badText(),
    };
  });
  check('老 LGA2011-3 + DDR3 仍能配成对', oldPlatform.pair.every((option) => option.selected && !option.disabled) && oldPlatform.bad.length === 0, oldPlatform);

  const power = await page.evaluate(() => {
    window.__compatTest.reset();
    window.__compatTest.set({ cpu: 'i7-13700', gpu: 'rtx5090' });
    return ['p450', 'p850', 'p1000', 'p1200'].map((id) => window.__compatTest.option('psu', id));
  });
  check('高端配置按统一功率估算置灰小电源', power.slice(0, 3).every((option) => option.disabled) && !power[3].disabled && power[1].text.includes('功率不足'), power);

  const threshold = await page.evaluate(() => {
    window.__compatTest.reset();
    const cpu = window.HW_DATA.cpus.find((item) => item.id === 'i7-13700');
    const original = cpu.maxW;
    cpu.maxW = 200; // 仅当前页面内存中的边界测试，不写数据文件
    window.__compatTest.set({ cpu: 'i7-13700', cooler: 'air-single' });
    const result = {
      low: window.__compatTest.option('cooler', 'air-low'),
      boundary: window.__compatTest.option('cooler', 'air-single'),
      badges: window.__compatTest.badges(),
    };
    cpu.maxW = original;
    window.__compatTest.set({ cooler: 'air-dual' });
    return result;
  });
  check('散热 75% 边界不禁用，仅余量不足时警告',
    threshold.low.disabled && !threshold.boundary.disabled &&
    threshold.badges.some((badge) => badge.cls.includes('warn') && badge.text.includes('散热余量偏小')) &&
    !threshold.badges.some((badge) => badge.cls.includes('bad') && badge.text.includes('散热压不住')), threshold);

  const warnings = await page.evaluate(() => {
    window.__compatTest.reset();
    window.__compatTest.set({ cpu: 'i5-12600k', mb: 'b760m' });
    const oc = { option: window.__compatTest.option('mb', 'b760m'), badges: window.__compatTest.badges() };
    window.__compatTest.set({ cpu: 'i5-14400f', mb: 'h610m' });
    const bios = { option: window.__compatTest.option('mb', 'h610m'), badges: window.__compatTest.badges() };
    window.__compatTest.reset();
    window.__compatTest.set({ cpu: 'i3-12100f' });
    const igpu = {
      blankGpu: window.__compatTest.blank('gpu'),
      gpu: window.__compatTest.option('gpu', 'gtx1650'),
      bad: window.__compatTest.badText(),
    };
    return { oc, bios, igpu };
  });
  check('不能超频与 BIOS 提醒不误置灰',
    !warnings.oc.option.disabled && warnings.oc.badges.some((badge) => badge.text.includes('不能超频')) &&
    !warnings.bios.option.disabled && warnings.bios.badges.some((badge) => badge.text.includes('BIOS')), warnings);
  check('无核显只提示需要显卡，不禁用显卡或空选项',
    !warnings.igpu.blankGpu.disabled && !warnings.igpu.gpu.disabled && warnings.igpu.bad.some((text) => text.includes('没有核显')), warnings.igpu);

  const currentConflict = await page.evaluate(() => {
    window.__compatTest.reset();
    window.__compatTest.set({ mb: 'b650m' });
    window.__compatTest.set({ cpu: 'r5-5600' });
    const conflict = {
      value: document.getElementById('k-cpu').value,
      option: window.__compatTest.option('cpu', 'r5-5600'),
      bad: window.__compatTest.badText(),
    };
    window.__compatTest.set({ mb: 'a520m' });
    conflict.resolved = {
      option: window.__compatTest.option('cpu', 'r5-5600'),
      bad: window.__compatTest.badText(),
    };
    return conflict;
  });
  check('当前已选不兼容件保留、标出且不锁死，修正后恢复',
    currentConflict.value === 'r5-5600' && currentConflict.option.selected &&
    !currentConflict.option.disabled && currentConflict.option.text.includes('当前不兼容') &&
    currentConflict.option.className.includes('is-current-conflict') &&
    currentConflict.bad.some((text) => text.includes('接口对不上')) &&
    !currentConflict.resolved.option.disabled && !currentConflict.resolved.option.text.includes('当前不兼容'), currentConflict);

  const cpuDrivenConflict = await page.evaluate(() => {
    window.__compatTest.reset();
    window.__compatTest.set({ cpu: 'r5-5600', mb: 'a520m' });
    window.__compatTest.set({ cpu: 'r5-9600' });
    return {
      selected: document.getElementById('k-cpu').value,
      current: window.__compatTest.option('cpu', 'r5-9600'),
      previous: window.__compatTest.option('cpu', 'r5-5600'),
      incompatible: window.__compatTest.option('cpu', 'r7-7700'),
      mb: window.__compatTest.option('mb', 'a520m'),
      bad: window.__compatTest.badText(),
    };
  });
  check('先选 CPU 后改 CPU：当前冲突保留，错误插槽置灰且兼容旧选可再选',
    cpuDrivenConflict.selected === 'r5-9600' && !cpuDrivenConflict.current.disabled &&
    cpuDrivenConflict.current.text.includes('当前不兼容') && cpuDrivenConflict.incompatible.disabled &&
    !cpuDrivenConflict.previous.disabled && !cpuDrivenConflict.mb.disabled &&
    cpuDrivenConflict.bad.some((text) => text.includes('接口对不上')), cpuDrivenConflict);

  const oldIds = 'r5-5600~gtx1060-6g~b650m~d4-8x2-3200~nv4-1t~p400~air-single~matx';
  const oldPrices = '800~900~1000~300~400~250~80~120';
  const oldName = '旧不兼容配置';
  await page.goto(base + '#c=' + encodeURIComponent(oldIds + '|' + oldPrices + '|' + oldName), { timeout: 30000 });
  await page.reload({ timeout: 30000 });
  await ready();
  await installHelpers();
  const restored = await page.evaluate(() => ({
    selected: window.__compatTest.selected(),
    prices: [...document.querySelectorAll('[id^="k-price-"]')].map((input) => input.value),
    name: document.getElementById('k-name').value,
    current: [
      window.__compatTest.option('cpu', 'r5-5600'),
      window.__compatTest.option('mb', 'b650m'),
      window.__compatTest.option('mem', 'd4-8x2-3200'),
    ],
    bad: window.__compatTest.badText(),
    hash: location.hash,
  }));
  check('旧不兼容 #c= 完整恢复且当前冲突不被清空',
    Object.values(restored.selected).join('~') === oldIds &&
    restored.prices.join('~') === oldPrices && restored.name === oldName &&
    restored.current.every((option) => option.selected && !option.disabled && option.text.includes('当前不兼容')) &&
    restored.bad.some((text) => text.includes('接口对不上')) &&
    restored.bad.some((text) => text.includes('内存对不上')), restored);

  await page.evaluate(() => {
    document.getElementById('k-mb').value = 'a520m';
    document.getElementById('k-mb').dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('k-preview').scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  await page.screenshot({ path: path.join(outDir, 'build-compat-desktop.png'), fullPage: false });

  await setViewport(390, 844);
  await page.goto(base, { timeout: 30000 });
  await ready();
  await installHelpers();
  const mobile = await page.evaluate(() => {
    window.__compatTest.set({ cpu: 'i5-13400f', mb: 'h610m-d5', mem: 'd5-8x2-5600', case: 'matx' });
    return {
      innerWidth: window.innerWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hint: document.querySelector('#wz-2 .tool-hint')?.textContent.trim(),
      disabledMbCount: [...document.getElementById('k-mb').options].filter((option) => option.disabled).length,
      disabledMemCount: [...document.getElementById('k-mem').options].filter((option) => option.disabled).length,
      errors: window.__compatErrors,
    };
  });
  await page.screenshot({ path: path.join(outDir, 'build-compat-mobile.png'), fullPage: false });
  check('390px 手机无横向溢出且联动可用', mobile.overflow === 0 && mobile.disabledMbCount > 0 && mobile.disabledMemCount > 0, mobile);
  check('页面说明包含灰色禁选与不自动替换', mobile.hint.includes('灰色选项表示与已选配件不兼容') && mobile.hint.includes('不会自动替换'), mobile);
  check('浏览器操作期间无未捕获脚本错误', mobile.errors.length === 0, mobile.errors);

  report.finishedAt = new Date().toISOString();
  report.pass = tests.filter((test) => test.pass).length;
  report.fail = tests.filter((test) => !test.pass).length;
} catch (error) {
  report.error = String(error && error.stack || error);
  report.finishedAt = new Date().toISOString();
  report.pass = tests.filter((test) => test.pass).length;
  report.fail = tests.filter((test) => !test.pass).length;
  throw error;
} finally {
  await fs.writeFile(path.join(outDir, 'build-compat-browser-report.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({ taskSpaceId: task.spaceId, pass: report.pass, fail: report.fail, error: report.error || null, tests: report.tests.map(({ name, pass }) => ({ name, pass })) }, null, 2));
}
