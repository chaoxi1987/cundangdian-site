const fs=require('fs');
const ns=fs.readFileSync('dist/week/ns/index.html','utf8');
const i=ns.indexOf('deal-sec');
console.log('deal-sec 出现次数', (ns.match(/deal-sec/g)||[]).length);
console.log('含「网友整理」', ns.includes('网友整理'));
console.log('含「实体卡带」', ns.includes('实体卡带'));
const j=ns.indexOf('实体卡带');
console.log(JSON.stringify(ns.slice(j-200, j+300)));
