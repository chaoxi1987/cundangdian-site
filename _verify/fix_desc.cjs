const fs=require("fs");
const p="F:/AI/网站/网站项目/sites.json";
const d=JSON.parse(fs.readFileSync(p,"utf8"));
const fix={"greenmangaming":"正版 Key 商城，经常打折","deku-deals":"Switch 折扣与史低提醒"};
d.sites.forEach(s=>{ if(fix[s.id]) s.desc=fix[s.id]; });
fs.writeFileSync(p, JSON.stringify(d,null,1)+"\n","utf8");
console.log("ok");
