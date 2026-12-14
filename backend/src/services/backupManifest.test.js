const test = require('node:test');
const assert = require('node:assert');
const { BACKUP_MODELS, EXCLUDED_MODELS } = require('./backupManifest');

test('备份清单 fileName 不重复', () => {
  const names = BACKUP_MODELS.map((m) => m.fileName);
  assert.strictEqual(new Set(names).size, names.length);
});

test('备份清单每项 model 都有 modelName', () => {
  for (const { model, fileName } of BACKUP_MODELS) {
    assert.ok(model && typeof model.modelName === 'string' && model.modelName, `${fileName} 缺少 modelName`);
  }
});

test('models 目录下每个模型都在备份清单或排除清单里', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const mongoose = require('mongoose');
  const dir = path.join(__dirname, '..', 'models');
  for (const f of fs.readdirSync(dir)) {
    if (f.endsWith('.js') && !f.endsWith('.test.js')) require(path.join(dir, f));
  }
  const backedUp = new Set(BACKUP_MODELS.map((m) => m.model.modelName));
  const missing = mongoose.modelNames().filter((n) => !backedUp.has(n) && !(n in EXCLUDED_MODELS));
  assert.deepStrictEqual(missing, [], `以下模型既不在 BACKUP_MODELS 也不在 EXCLUDED_MODELS：${missing.join(', ')}`);
  for (const name of Object.keys(EXCLUDED_MODELS)) {
    assert.ok(!backedUp.has(name), `${name} 同时在备份和排除清单里`);
    assert.ok(mongoose.modelNames().includes(name), `排除清单里的 ${name} 不是已注册的模型`);
  }
});

test('恢复顺序：班级成员在用户和班级之后', () => {
  const order = BACKUP_MODELS.map((m) => m.model.modelName);
  assert.ok(order.indexOf('ClassMembership') > order.indexOf('User'));
  assert.ok(order.indexOf('ClassMembership') > order.indexOf('Class'));
});

test('buildBackupInfo 输出元信息字段齐全，counts 与传入一致', () => {
  const { buildBackupInfo, APP_VERSION, BACKUP_INFO_FILE } = require('./backupManifest');
  const counts = { 'users.json': 3, 'classes.json': 0 };
  const info = buildBackupInfo({ counts, createdAt: new Date('2026-12-14T08:00:00Z') });
  assert.deepStrictEqual(Object.keys(info).sort(), ['appVersion', 'counts', 'createdAt', 'format']);
  assert.strictEqual(info.format, 1);
  assert.strictEqual(info.createdAt, '2026-12-14T08:00:00.000Z');
  assert.strictEqual(info.appVersion, APP_VERSION);
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.deepStrictEqual(info.counts, counts);
  assert.notStrictEqual(info.counts, counts);
  assert.ok(!Number.isNaN(Date.parse(buildBackupInfo().createdAt)));
  assert.deepStrictEqual(buildBackupInfo().counts, {});
  // 元信息文件名不能与任何集合文件重名，否则恢复时会被当成数据读取
  assert.ok(!BACKUP_MODELS.some(m => m.fileName === BACKUP_INFO_FILE));
});
