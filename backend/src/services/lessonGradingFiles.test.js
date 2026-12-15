const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const Lesson = require('../models/Lesson');
const gradingFiles = require('./lessonGradingFiles');

const uploads = path.join(__dirname, '../../uploads');

test('导出打包批阅文件，导入后按新课时与活动 ID 恢复，缺失的引用被清除', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'grading-files-'));
  const exportDir = path.join(dir, 'export');
  await fs.mkdir(exportDir);
  const reference = path.join(dir, 'answer.pptx');
  await fs.writeFile(reference, 'reference');
  const exported = {
    activities: [
      { title: 'PPT', type: 'assignment', pptGradingSettings: { enabled: true,
        referenceFile: { filename: 'a.pptx', originalName: '答案.pptx', path: reference },
        originalFile: { filename: 'b.pptx', path: path.join(dir, 'missing.pptx') },
        rules: [{ id: 'r1', score: 2 }] } }
    ]
  };
  const entries = await gradingFiles.collect(exported, exportDir);
  assert.deepEqual(entries, [{ activityIndex: 0, kind: 'ppt', role: 'reference', file: 'grading/0-ppt-reference.pptx' }]);

  const lesson = new Lesson({ title: '导入', course: new Lesson()._id, unit: new Lesson()._id, activities: exported.activities });
  t.after(() => Promise.all([
    fs.rm(dir, { recursive: true, force: true }),
    fs.rm(path.join(uploads, 'ppt-grading', lesson._id.toString()), { recursive: true, force: true })
  ]));
  await gradingFiles.restore(lesson, exportDir, [...entries, { activityIndex: 0, kind: 'ppt', role: 'original', file: '../../etc/passwd' }]);

  const settings = lesson.activities[0].pptGradingSettings;
  assert.match(settings.referenceFile.path, new RegExp(`^uploads/ppt-grading/${lesson._id}/${lesson.activities[0]._id}/`));
  assert.equal(settings.referenceFile.originalName, '答案.pptx');
  assert.equal(await fs.readFile(path.join(uploads, '..', settings.referenceFile.path), 'utf8'), 'reference');
  assert.equal(settings.originalFile?.path, undefined);
  assert.equal(settings.rules.length, 1);
});

test('dropMissingFiles 清除指向不存在文件的记录', async () => {
  const settings = { referenceFile: { path: 'uploads/ppt-grading/none/none/x.pptx' }, originalFile: undefined };
  assert.equal(await gradingFiles.dropMissingFiles(settings), true);
  assert.equal(settings.referenceFile, undefined);
  assert.equal(await gradingFiles.dropMissingFiles(settings), false);
});
