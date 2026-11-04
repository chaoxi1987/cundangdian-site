const fs = require('fs');
const lines = fs.readFileSync('F:/AI/网站/_verify/lastcheck.txt', 'utf8').split(/\r?\n/).filter(Boolean);
const ok = /通过|正确|有 |个站|已|正常|现在|篇|条|行/;
lines.forEach((l, i) => {
  if (!ok.test(l)) console.log('?? ' + l);
});
console.log('total lines:', lines.length);
