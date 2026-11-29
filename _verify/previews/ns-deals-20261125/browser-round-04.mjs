const task = await taskSpace(3);
const page = task.page("p1");
const out = "F:/AI/网站/网站项目/_verify/previews/ns-deals-20261125";
await page.goto("http://127.0.0.1:8130/_verify/previews/ns-deals-20261125/index.html", { timeout: 30000 });
await page.waitForFunction(() => document.querySelectorAll(".prose table").length === 3);
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false, screenWidth: 1440, screenHeight: 1000 });
await page.evaluate(() => document.querySelectorAll(".table-wrap")[1].scrollIntoView({ block: "start", behavior: "instant" }));
await page.screenshot({ path: `${out}/desktop-table2-light.png` });
await page.evaluate(() => document.querySelectorAll(".table-wrap")[2].scrollIntoView({ block: "start", behavior: "instant" }));
await page.screenshot({ path: `${out}/desktop-table3-light.png` });
const tables = await page.evaluate(() => [...document.querySelectorAll(".prose table")].map((table) => ({
  rows: table.querySelectorAll("tbody tr").length,
  tags: table.querySelectorAll(".tag").length,
  expired: table.querySelectorAll("tr.is-expired").length,
  ending: table.querySelectorAll("tr.is-ending").length,
  priceTags: table.querySelectorAll(".price-sub .tag").length,
})));
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 });
await page.evaluate(() => document.querySelectorAll(".table-wrap")[1].scrollIntoView({ block: "start", behavior: "instant" }));
await page.screenshot({ path: `${out}/mobile-table2-light-start.png` });
await page.evaluate(() => { document.querySelectorAll(".table-wrap")[1].scrollLeft = 99999; });
await page.screenshot({ path: `${out}/mobile-table2-light-end.png` });
console.log(JSON.stringify({ taskSpaceId: task.spaceId, tables }, null, 2));
