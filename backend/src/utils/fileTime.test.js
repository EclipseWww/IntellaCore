const test = require('node:test');
const assert = require('node:assert/strict');
const { fileCreatedAt, backupCreatedAt } = require('./fileTime');

test('没有创建时间（Windows 上 Docker 挂载目录）时用修改时间', () => {
  const mtime = new Date('2026-12-15T01:00:00Z');
  assert.equal(fileCreatedAt({ birthtimeMs: 0, birthtime: new Date(0), mtime }), mtime);
  const birthtime = new Date('2026-12-14T01:00:00Z');
  assert.equal(fileCreatedAt({ birthtimeMs: birthtime.getTime(), birthtime, mtime }), birthtime);
});

test('备份时间优先取文件名中的时间', () => {
  const stats = { birthtimeMs: 0, birthtime: new Date(0), mtime: new Date('2027-01-01T00:00:00Z') };
  assert.equal(backupCreatedAt('auto-backup-2026-12-10T19-00-00.148Z.zip', stats).toISOString(), '2026-12-10T19:00:00.148Z');
  assert.equal(backupCreatedAt('backup-2026-12-15T00-08-36.880Z.zip', stats).toISOString(), '2026-12-15T00:08:36.880Z');
  assert.equal(backupCreatedAt('my-backup.zip', stats), stats.mtime);
});
