const fs = require("fs");
let s = fs.readFileSync("_verify/audit_hw.cjs", "utf8");
s = s.replace('const memTypes = new Set(mem.map((m) => m.type));', 'const memTypes = new Set(mem.map((m) => m.mem));');
s = s.replace('if (g.psuRec < g.tdp * 2) push(\'警\', `${g.name}：电源建议 ${g.psuRec}W 对 ${g.tdp}W 的卡偏低`);',
  'const floor = Math.max(Math.round(g.tdp * 1.6), 300);\n  if (g.psuRec < floor) push(\'警\', `${g.name}：电源建议 ${g.psuRec}W 低于经验下限 ${floor}W（${g.tdp}W 卡）`);');
fs.writeFileSync("_verify/audit_hw.cjs", s, "utf8");
console.log("patched");
