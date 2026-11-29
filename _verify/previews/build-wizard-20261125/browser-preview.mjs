const fs = await import('node:fs/promises');
const path = await import('node:path');

const goalName = 'verify build wizard three-phase local preview 20261125';
const existing = (await listTaskSpaces()).find((space) => space.name === goalName);
const task = existing ? await taskSpace(existing.id) : await taskSpace(goalName);
const page = task.page('p1');
const outDir = 'F:/AI/网站/网站项目/_verify/previews/build-wizard-20261125';
const url = 'http://127.0.0.1:8765/_verify/previews/build-wizard-20261125/';

async function setViewport(width, height) {
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 700,
  });
}

async function ready() {
  await page.waitForFunction(() => {
    const frame = document.getElementById('preview-frame');
    return frame && frame.contentDocument && frame.contentDocument.body?.getAttribute('data-preview-ready') === 'true';
  }, undefined, { timeout: 20000 });
}

async function scrollPhase(id) {
  await page.evaluate((phaseId) => {
    const frame = document.getElementById('preview-frame');
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    const phase = doc.getElementById(phaseId);
    const target = doc.documentElement.clientWidth <= 640 ? 116 : 142;
    const top = phase.getBoundingClientRect().top + win.scrollY - target;
    win.scrollTo({ top, behavior: 'instant' });
  }, id);
  await page.waitForFunction((phaseId) => {
    const frame = document.getElementById('preview-frame');
    const doc = frame.contentDocument;
    const rect = doc.getElementById(phaseId)?.getBoundingClientRect();
    const target = doc.documentElement.clientWidth <= 640 ? 116 : 142;
    return rect && Math.abs(rect.top - target) < 10;
  }, id, { timeout: 10000 });
}

await setViewport(1440, 1000);
await page.goto(url, { timeout: 30000 });
await ready();
console.log('stage: initial ready');

const initial = await page.evaluate(() => {
  const doc = document.getElementById('preview-frame').contentDocument;
  const route = [...doc.querySelectorAll('.preview-route__item')].map((el) => el.textContent.replace(/\s+/g, ' ').trim());
  const phases = [...doc.querySelectorAll('.preview-phase')].map((el) => el.id);
  const checks = doc.querySelectorAll('[data-check-item="assembly"]').length;
  const tuneChecks = doc.querySelectorAll('[data-check-item="tune"]').length;
  const quickEntries = [...doc.querySelectorAll('.preview-quick__item')].map((el) => el.textContent.replace(/\s+/g, ' ').trim());
  const openSteps = [...doc.querySelectorAll('[data-wz-step]')].filter((el) => el.open).map((el) => el.id);
  return {
    title: doc.title,
    route,
    phases,
    assemblyChecks: checks,
    tuneChecks,
    quickEntries,
    openSteps,
    overflow: doc.documentElement.scrollWidth - doc.documentElement.clientWidth,
  };
});

await page.screenshot({ path: path.join(outDir, 'desktop-top.png') });

await page.click('.preview-quick__item--diy');
await page.waitForFunction(() => document.getElementById('preview-frame').contentDocument.getElementById('wz-2')?.open);
const diyEntry = await page.evaluate(() => {
  const frame = document.getElementById('preview-frame');
  const doc = frame.contentDocument;
  return {
    step2Open: doc.getElementById('wz-2').open,
    hash: frame.contentWindow.location.hash,
    status: document.getElementById('preview-status').textContent.trim(),
  };
});
console.log('stage: DIY quick entry', JSON.stringify(diyEntry));
await page.screenshot({ path: path.join(outDir, 'desktop-diy.png') });

await page.click('button[data-phase="build"]');
await page.waitForFunction(() => document.getElementById('preview-frame').contentDocument.querySelector('button[data-phase="build"]')?.classList.contains('is-on'));
await scrollPhase('preview-phase-build');
await page.screenshot({ path: path.join(outDir, 'desktop-build.png') });
console.log('stage: desktop build');

await page.evaluate(() => {
  const input = document.getElementById('preview-frame').contentDocument.querySelector('input[data-check-item="assembly"]');
  input.scrollIntoView({ block: 'center', behavior: 'instant' });
  input.click();
});
await page.waitForFunction(() => document.getElementById('preview-frame').contentDocument.querySelector('[data-check-card="assembly"] .preview-progress')?.textContent.includes('1 / 8'));
const checkProgress = await page.evaluate(() => document.getElementById('preview-frame').contentDocument.querySelector('[data-check-card="assembly"] .preview-progress').textContent.trim());

await page.click('button[data-phase="tune"]');
await page.waitForFunction(() => {
  const doc = document.getElementById('preview-frame').contentDocument;
  return doc.querySelector('button[data-phase="tune"]')?.classList.contains('is-on') && doc.getElementById('wz-3')?.open;
});
await scrollPhase('preview-phase-tune');
await page.screenshot({ path: path.join(outDir, 'desktop-tune.png') });
console.log('stage: desktop tune');

await page.evaluate(() => document.getElementById('preview-frame').contentDocument.querySelector('button[data-phase="pick"]').click());
await page.waitForFunction(() => document.getElementById('preview-frame').contentDocument.getElementById('wz-1')?.open);
await page.evaluate(() => document.getElementById('preview-frame').contentDocument.querySelector('#wz-2 > summary').click());
await page.waitForFunction(() => document.getElementById('preview-frame').contentDocument.getElementById('wz-2')?.open);
await page.evaluate(() => document.getElementById('preview-frame').contentDocument.querySelector('#wz-2 button[data-wz-go="3"]').click());
await page.waitForFunction(() => {
  const doc = document.getElementById('preview-frame').contentDocument;
  return doc.getElementById('wz-3')?.open && doc.querySelector('button[data-phase="tune"]')?.classList.contains('is-on');
});
const carry = await page.evaluate(() => {
  const doc = document.getElementById('preview-frame').contentDocument;
  return {
    step3Open: doc.getElementById('wz-3').open,
    cpu: doc.getElementById('p-cpu').value,
    gpu: doc.getElementById('p-gpu').value,
    status: document.getElementById('preview-status').textContent.trim(),
  };
});
console.log('stage: cross-step carry', JSON.stringify(carry));

await setViewport(390, 844);
await page.reload({ timeout: 30000 });
await ready();
console.log('stage: mobile ready');
const mobile = await page.evaluate(() => {
  const frame = document.getElementById('preview-frame');
  const doc = frame.contentDocument;
  return {
    frameWidth: frame.clientWidth,
    pageWidth: doc.documentElement.clientWidth,
    overflow: doc.documentElement.scrollWidth - doc.documentElement.clientWidth,
    routeWidth: doc.querySelector('.preview-route')?.getBoundingClientRect().width,
    routeScrollWidth: doc.querySelector('.preview-route')?.scrollWidth,
    phases: doc.querySelectorAll('.preview-phase').length,
    assemblyChecks: doc.querySelectorAll('[data-check-item="assembly"]').length,
    quickEntries: doc.querySelectorAll('.preview-quick__item').length,
  };
});
await page.screenshot({ path: path.join(outDir, 'mobile-top.png') });
await page.click('button[data-phase="build"]');
await scrollPhase('preview-phase-build');
await page.screenshot({ path: path.join(outDir, 'mobile-build.png') });

await page.click('button[data-width="mobile"]');
const widthMobile = await page.evaluate(() => ({
  pressed: document.querySelector('button[data-width="mobile"]').getAttribute('aria-pressed'),
  frameWidth: document.getElementById('preview-frame').getBoundingClientRect().width,
  mobileClass: document.getElementById('preview-stage').classList.contains('is-mobile'),
}));
await page.click('button[data-width="desktop"]');
const widthDesktop = await page.evaluate(() => ({
  pressed: document.querySelector('button[data-width="desktop"]').getAttribute('aria-pressed'),
  frameWidth: document.getElementById('preview-frame').getBoundingClientRect().width,
  mobileClass: document.getElementById('preview-stage').classList.contains('is-mobile'),
}));
const widthControls = { mobile: widthMobile, desktop: widthDesktop };

const report = {
  url,
  checkedAt: new Date().toISOString(),
  initial,
  diyEntry,
  checkProgress,
  carry,
  mobile,
  widthControls,
  screenshots: [
    'desktop-top.png',
    'desktop-diy.png',
    'desktop-build.png',
    'desktop-tune.png',
    'mobile-top.png',
    'mobile-build.png',
  ],
};
await fs.writeFile(path.join(outDir, 'browser-report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));
await task.finish({ keep: [] });
