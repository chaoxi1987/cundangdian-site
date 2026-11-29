const fs=require('fs');
const ns=fs.readFileSync('dist/week/ns/index.html','utf8');
const m=[...ns.matchAll(/<p class="deal-sec__note">([^<]*)<\/p>/g)];
console.log('note 段数',m.length);
m.forEach((x,i)=>console.log(i, x[1].slice(0,120)));
const h=[...ns.matchAll(/<h2 class="label-tab">([^<]*)<\/h2>/g)];
console.log('标题:', h.map(x=>x[1]));
