const fs=require('fs');
const h=JSON.parse(fs.readFileSync('_verify/_deals/hub.json','utf8'));
const c=h.sections.cartridge||[];
console.log('cartridge 条数',c.length);
console.log('前6条:');
c.slice(0,6).forEach(r=>console.log(JSON.stringify({name:r.name,orig:r.orig,price:r.price,off:r.off,until:r.until,low:r.low,url:r.url,src:r.src})));
console.log('价格里带¥的条数:', c.filter(r=>/¥/.test(String(r.price))).length);
console.log('url 非空的条数:', c.filter(r=>r.url).length);
