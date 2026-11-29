const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const target = path.join(root, 'docs', '交接-当前.md');
const START = '<!-- AUTO:START -->';
const END = '<!-- AUTO:END -->';

function readInput() {
  const arg = process.argv[2];
  if (arg) {
    if (fs.existsSync(arg)) return fs.readFileSync(arg, 'utf8');
    return arg;
  }
  return fs.readFileSync(0, 'utf8');
}

function oneLine(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

function timeText(value) {
  if (!value) return '时间未知';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return oneLine(value);
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false
  }).format(date).replace(/\//g, '-') + '（北京时间）';
}

function numberText(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('zh-CN') : '未知';
}

function packageBlock(data) {
  const stamp = oneLine(data.stamp || '未知');
  const file = oneLine(data.file || '未知');
  const bytes = numberText(data.bytes);
  const files = numberText(data.files);
  const sha = oneLine(data.sha256 || '未知');
  const indexnow = oneLine(data.indexnow || '未知');
  return [
    '- 最近正式包：**' + stamp + '** — `' + file + '`；' + files + ' 文件 / ' + bytes + ' B；出包 ' + timeText(data.time) + '。',
    '- 包 SHA256：`' + sha + '`',
    '- 出包脚本不上传；IndexNow：' + indexnow + '。'
  ].join('\n');
}

function deployBlock(data) {
  const labels = { success: '成功', failed: '失败', partial: '部分成功', skipped: '跳过' };
  const status = labels[data.status] || oneLine(data.status || '未知');
  const leg = data.leg === 'all' ? '主站采集白名单' : (data.leg === 'deal' ? '主站采集白名单' : oneLine(data.leg));
  const detail = oneLine(data.detail || '无补充说明');
  return '- 最近采集自动部署：' + timeText(data.time) + '；**' + status + '**（' + leg + '）— ' + detail + '。';
}

try {
  const data = JSON.parse(readInput());
  if (!data || !['package', 'deploy'].includes(data.kind)) {
    throw new Error('kind 只能是 package 或 deploy');
  }
  const current = fs.readFileSync(target, 'utf8');
  const a = current.indexOf(START);
  const b = current.indexOf(END, a + START.length);
  if (a < 0 || b < 0) throw new Error('交接-当前.md 缺少自动状态标记');
  const prefix = current.slice(0, a + START.length);
  const suffix = current.slice(b);
  const oldLines = current.slice(a + START.length, b).split('\n').map(line => line.trim()).filter(Boolean);
  const kept = oldLines.filter(line => data.kind === 'package'
    ? !/^- (最近正式包|包 SHA256|出包脚本)/.test(line)
    : !line.startsWith('- 最近采集自动部署：'));
  const added = data.kind === 'package'
    ? packageBlock(data).split('\n')
    : [deployBlock(data)];
  const updated = kept.concat(added);
  const rank = line => /^- 最近正式包：/.test(line) ? 0
    : (/^- 包 SHA256：/.test(line) ? 1
    : (/^- 出包脚本/.test(line) ? 2
    : (line.startsWith('- 最近采集自动部署：') ? 3 : 4)));
  updated.sort((a, b) => rank(a) - rank(b));
  const block = '\n' + updated.join('\n') + '\n';
  const next = prefix + block + suffix;
  const temp = target + '.tmp';
  fs.writeFileSync(temp, next, 'utf8');
  fs.renameSync(temp, target);
  console.log('交接-当前.md 自动状态已更新：' + data.kind);
} catch (error) {
  console.error('更新交接状态失败：' + error.message);
  process.exitCode = 1;
}
