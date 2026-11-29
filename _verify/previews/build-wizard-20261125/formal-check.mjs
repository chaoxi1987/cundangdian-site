import { mkdir } from 'node:fs/promises';

const outDir = 'F:/AI/网站/网站项目/_verify/previews/build-wizard-20261125';
await mkdir(outDir, { recursive: true });
const base = 'http://127.0.0.1:8765/dist/tools/build/index.html';
const task = await taskSpace(7);
const page = task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride', {
  width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false,
});
await page.goto(base + '?formal=clean');
await page.waitForFunction(() => window.__WZ_BUILD__ && document.querySelectorAll('#k-cpu option').length > 1, undefined, { timeout: 15000 });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

const readState = () => page.evaluate(() => {
  const openSteps = [...document.querySelectorAll('[data-wz-step]')].filter(n => n.open).map(n => n.id);
  const visiblePanel = [...document.querySelectorAll('[data-wz-panel]')].filter(n => !n.hidden).map(n => n.getAttribute('data-wz-panel'));
  const quick = document.querySelector('.wz-quick');
  const route = document.querySelector('.wz-route');
  return {
    openSteps,
    visiblePanel,
    hash: location.hash,
    phaseCount: document.querySelectorAll('[data-wz-phase-section]').length,
    quickCount: quick ? quick.children.length : 0,
    quickDisplay: quick ? getComputedStyle(quick).display : '',
    routePosition: route ? getComputedStyle(route).position : '',
    routeHeight: route ? Math.round(route.getBoundingClientRect().height) : 0,
    assemblyChecks: document.querySelectorAll('[data-wz-check-card="assembly"] [data-wz-check-item]').length,
    tuneChecks: document.querySelectorAll('[data-wz-check-card="tune"] [data-wz-check-item]').length,
    overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
    bodyWidth: document.documentElement.clientWidth,
  };
});

const initial = await readState();
await page.screenshot({ path: outDir + '/formal-desktop-top.png' });

await page.click('.wz-quick__item--diy');
await page.waitForFunction(() => document.getElementById('wz-2').open && location.hash.includes('s=2'), undefined, { timeout: 5000 });
const diy = await readState();

await page.evaluate(() => {
  const cpu = document.getElementById('k-cpu');
  const gpu = document.getElementById('k-gpu');
  cpu.selectedIndex = 1;
  gpu.selectedIndex = 1;
  cpu.dispatchEvent(new Event('change', { bubbles: true }));
  gpu.dispatchEvent(new Event('change', { bubbles: true }));
});
const selected = await page.evaluate(() => ({
  cpu: document.getElementById('k-cpu').value,
  gpu: document.getElementById('k-gpu').value,
}));
await page.click('#wz-2 button[data-wz-go="3"][data-wz-psu]');
await page.waitForFunction(() => document.getElementById('wz-3').open && !document.querySelector('[data-wz-panel="psu"]').hidden, undefined, { timeout: 5000 });
const carry = await page.evaluate(() => ({
  cpu: document.getElementById('p-cpu').value,
  gpu: document.getElementById('p-gpu').value,
}));
await page.click('#wz-3 .wz-subtabs [data-wz-sub="tier"]');
await page.waitForFunction(() => !document.querySelector('[data-wz-panel="tier"]').hidden, undefined, { timeout: 5000 });
const tier = await page.evaluate(() => ({
  tierVisible: !document.querySelector('[data-wz-panel="tier"]').hidden,
  psuHidden: document.querySelector('[data-wz-panel="psu"]').hidden,
  pressed: document.querySelector('#wz-3 .wz-subtabs [data-wz-sub="tier"]').getAttribute('aria-pressed'),
}));

await page.click('.wz-route [data-wz-phase="build"]');
await page.waitForFunction(() => [...document.querySelectorAll('[data-wz-step]')].every(n => !n.open), undefined, { timeout: 5000 });
await page.evaluate(() => document.getElementById('wz-phase-build').scrollIntoView({ behavior: 'instant', block: 'start' }));
await page.waitForTimeout(250);
await page.screenshot({ path: outDir + '/formal-desktop-build.png' });
await page.click('[data-wz-check-card="assembly"] .wz-checklist label:nth-child(1) input');
await page.waitForFunction(() => document.querySelector('[data-wz-check-card="assembly"] .wz-check-progress').textContent.includes('1 / 8'), undefined, { timeout: 5000 });
const assemblyProgress = await page.evaluate(() => document.querySelector('[data-wz-check-card="assembly"] .wz-check-progress').textContent);
await page.click('[data-wz-check-card="assembly"] [data-wz-check-reset]');
await page.waitForFunction(() => document.querySelector('[data-wz-check-card="assembly"] .wz-check-progress').textContent.includes('0 / 8'), undefined, { timeout: 5000 });
const assemblyReset = await page.evaluate(() => ({
  progress: document.querySelector('[data-wz-check-card="assembly"] .wz-check-progress').textContent,
  checked: document.querySelectorAll('[data-wz-check-card="assembly"] [data-wz-check-item]:checked').length,
}));

await page.click('.wz-route [data-wz-phase="tune"]');
await page.waitForFunction(() => document.getElementById('wz-3').open, undefined, { timeout: 5000 });
await page.evaluate(() => document.getElementById('wz-phase-tune').scrollIntoView({ behavior: 'instant', block: 'start' }));
await page.waitForTimeout(250);
await page.screenshot({ path: outDir + '/formal-desktop-tune.png' });
await page.click('[data-wz-check-card="tune"] .wz-checklist label:nth-child(1) input');
await page.waitForFunction(() => document.querySelector('[data-wz-check-card="tune"] .wz-check-progress').textContent.includes('1 / 6'), undefined, { timeout: 5000 });
const tuneProgress = await page.evaluate(() => document.querySelector('[data-wz-check-card="tune"] .wz-check-progress').textContent);
await page.click('[data-wz-check-card="tune"] [data-wz-check-reset]');
await page.waitForFunction(() => document.querySelector('[data-wz-check-card="tune"] .wz-check-progress').textContent.includes('0 / 6'), undefined, { timeout: 5000 });
const tuneReset = await page.evaluate(() => ({
  progress: document.querySelector('[data-wz-check-card="tune"] .wz-check-progress').textContent,
  checked: document.querySelectorAll('[data-wz-check-card="tune"] [data-wz-check-item]:checked').length,
}));

await page.goto(base + '?formal=legacy-b#b=6000');
await page.waitForFunction(() => document.getElementById('wz-2').open, undefined, { timeout: 5000 });
const legacyB = await readState();
await page.goto(base + '?formal=legacy-tier#t=1');
await page.waitForFunction(() => document.getElementById('wz-3').open && !document.querySelector('[data-wz-panel="tier"]').hidden, undefined, { timeout: 5000 });
const legacyTier = await readState();

await page.cdp('Emulation.setDeviceMetricsOverride', {
  width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
});
await page.goto(base + '?formal=mobile');
await page.waitForFunction(() => window.__WZ_BUILD__ && document.querySelectorAll('#k-cpu option').length > 1, undefined, { timeout: 15000 });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
const mobile = await readState();
await page.screenshot({ path: outDir + '/formal-mobile-top.png' });

await page.cdp('Emulation.setScriptExecutionDisabled', { value: true });
await page.goto(base + '?formal=nojs');
await page.waitForSelector('#wz-3[open]', { timeout: 10000 });
const nojs = await page.evaluate(() => ({
  openSteps: [...document.querySelectorAll('[data-wz-step]')].filter(n => n.open).map(n => n.id),
  quickHrefs: [...document.querySelectorAll('.wz-quick__item')].map(n => n.getAttribute('href')),
  assemblyChecks: document.querySelectorAll('[data-wz-check-card="assembly"] [data-wz-check-item]').length,
  tuneChecks: document.querySelectorAll('[data-wz-check-card="tune"] [data-wz-check-item]').length,
}));
await page.cdp('Emulation.setScriptExecutionDisabled', { value: false });

console.log(JSON.stringify({
  taskSpaceId: task.spaceId,
  initial,
  diy,
  selected,
  carry,
  tier,
  assemblyProgress,
  assemblyReset,
  tuneProgress,
  tuneReset,
  legacyB,
  legacyTier,
  mobile,
  nojs,
}, null, 2));
