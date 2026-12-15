const test = require('node:test');
const assert = require('node:assert/strict');
const { isFullBackupDay, autoBackupsToDelete } = require('./scheduler');

test('北京时间星期日凌晨做完整备份', () => {
  assert.equal(isFullBackupDay(new Date('2026-12-19T19:00:00Z'), 'Asia/Shanghai'), true); // 周日 03:00
  assert.equal(isFullBackupDay(new Date('2026-12-20T19:00:00Z'), 'Asia/Shanghai'), false); // 周一 03:00
});

test('自动备份保留最近 5 份，并始终保留最近一份完整备份', () => {
  const day = n => new Date(Date.UTC(2026, 11, n, 19));
  const files = [
    { name: 'full-6', full: true, createdAt: day(6) },
    { name: 'full-13', full: true, createdAt: day(13) },
    ...[14, 15, 16, 17, 18, 19].map(n => ({ name: `d-${n}`, full: false, createdAt: day(n) }))
  ];
  assert.deepEqual(autoBackupsToDelete(files, 5).map(f => f.name).sort(), ['d-14', 'full-6']);
  assert.deepEqual(autoBackupsToDelete(files.slice(0, 3), 5), []);
});
