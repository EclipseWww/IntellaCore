const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../testing/reviewTestSupport');

function setup() {
    const created = [];
    const deleted = [];
    const log = load(require.resolve('./questionChangeLog'), {
        '../models/QuestionChange': {
            create: async doc => { if (doc.question === 'boom') throw new Error('db down'); created.push(doc); },
            deleteMany: async q => { deleted.push(q); }
        }
    });
    return { log, created, deleted };
}

const base = {
    type: 'SINGLE_CHOICE',
    content: '1+1=?',
    options: [{ _id: 'o1', content: '1', isCorrect: false }, { _id: 'o2', content: '2', isCorrect: true }],
    explanation: '',
    difficulty: 5,
    tags: ['数学']
};

test('只列出改动的字段，选项比较时忽略内部 _id', () => {
    const { log } = setup();
    const after = { ...base, content: '1+2=?', options: [{ _id: 'x1', content: '1', isCorrect: false }, { _id: 'x2', content: '2', isCorrect: true }] };
    const changes = JSON.parse(JSON.stringify(log.diffQuestion(base, after)));
    assert.deepEqual(changes, [{ field: 'content', label: '题目内容', before: '1+1=?', after: '1+2=?' }]);
});

test('改正确答案时记录修改前后的选项', () => {
    const { log } = setup();
    const after = { ...base, options: [{ content: '1', isCorrect: true }, { content: '2', isCorrect: false }] };
    const [change] = log.diffQuestion(base, after);
    assert.equal(change.label, '选项');
    assert.equal(change.before[1].isCorrect, true);
    assert.equal(change.after[0].isCorrect, true);
});

test('空值、缺失的字段和空标签视为相同，内容没变时没有改动', () => {
    const { log } = setup();
    assert.equal(log.diffQuestion({ ...base, title: undefined, tags: [] }, { ...base, title: '', tags: [' '] }).length, 0);
    assert.equal(log.diffQuestion(base, { ...base }).length, 0);
});

test('过长的内容截断保存', () => {
    const { log } = setup();
    const [change] = log.diffQuestion(base, { ...base, content: 'a'.repeat(6000) });
    assert.ok(change.after.length < 5100);
    assert.match(change.after, /已截断）$/);
});

test('记录修改人；写入失败不抛错', async () => {
    const { log, created } = setup();
    await log.record('q1', 'update', { _id: 't1', id: 't1' }, { version: 2 });
    assert.deepEqual({ ...created[0] }, { question: 'q1', action: 'update', by: 't1', version: 2 });
    await log.record('boom', 'update', { id: 't1' });
    assert.equal(created.length, 1);
});
