const test = require('node:test');
const assert = require('node:assert');
const { BACKUP_MODELS } = require('./backupManifest');

test('备份清单 fileName 不重复', () => {
  const names = BACKUP_MODELS.map((m) => m.fileName);
  assert.strictEqual(new Set(names).size, names.length);
});

test('备份清单每项 model 都有 modelName', () => {
  for (const { model, fileName } of BACKUP_MODELS) {
    assert.ok(model && typeof model.modelName === 'string' && model.modelName, `${fileName} 缺少 modelName`);
  }
});
