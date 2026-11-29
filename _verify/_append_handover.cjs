/* 兼容旧入口：统一转交新的自动状态写入器，避免再维护第二份交接文档。 */
const path = require('path');
const { spawnSync } = require('child_process');

const result = spawnSync(process.execPath, [path.join(__dirname, '_stamp_handover.cjs'), ...process.argv.slice(2)], {
  stdio: 'inherit'
});
if (result.error) {
  console.error('交接状态写入失败：' + result.error.message);
  process.exitCode = 1;
} else {
  process.exitCode = result.status == null ? 1 : result.status;
}
