const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../testing/reviewTestSupport');

// 学生 → 行政班 → 年级（入学年份）
function setup({ users = {}, classes = {} } = {}) {
    const query = map => ({ findById: id => ({ select: async () => map[String(id)] || null }) });
    return load(require.resolve('./htmlPublishScope'), {
        '../models/User': query(users),
        '../models/Class': query(classes)
    });
}

const world = setup({
    users: { s1: { classId: 'c1' }, s2: { classId: 'c2' }, loner: { classId: null }, club: { classId: 'e1' } },
    classes: { c1: { _id: 'c1', grade: 2024, type: 'admin' }, c2: { _id: 'c2', grade: 2024, type: 'admin' }, e1: { _id: 'e1', type: 'elective' } }
});

test('发布时记录作者的行政班和年级', async () => {
    assert.deepEqual({ ...await world.publishFields('s1', 'class') }, { publishScope: 'class', publishClass: 'c1', publishGrade: 2024 });
    assert.deepEqual({ ...await world.publishFields('s1', 'all') }, { publishScope: 'all', publishClass: 'c1', publishGrade: 2024 });
});

test('没有行政班的学生只能选所有人可见，范围不正确时拒绝', async () => {
    await assert.rejects(world.publishFields('loner', 'class'), { status: 400 });
    await assert.rejects(world.publishFields('club', 'grade'), { status: 400 });
    await assert.rejects(world.publishFields('s1', 'school'), { status: 400 });
    assert.equal((await world.publishFields('loner', 'all')).publishScope, 'all');
});

test('学生能看到所有人可见、本班、本年级和自己的作品', async () => {
    const filter = await world.visibilityFilter({ id: 's2', role: 'student' });
    const or = JSON.parse(JSON.stringify(filter.$or));
    assert.deepEqual(or, [
        { publishScope: { $in: [null, 'all'] } },
        { creator: 's2' },
        { publishScope: 'class', publishClass: 'c2' },
        { publishScope: 'grade', publishGrade: 2024 }
    ]);
});

test('未登录只看到所有人可见；教师、管理员看到全部', async () => {
    assert.deepEqual(JSON.parse(JSON.stringify(await world.visibilityFilter(null))), { publishScope: { $in: [null, 'all'] } });
    assert.deepEqual({ ...await world.visibilityFilter({ id: 't', role: 'teacher' }) }, {});
    assert.deepEqual({ ...await world.visibilityFilter({ id: 'a', role: 'admin' }) }, {});
});

test('没有行政班的学生只看到所有人可见和自己的作品', async () => {
    const filter = await world.visibilityFilter({ id: 'loner', role: 'student' });
    assert.equal(filter.$or.length, 2);
});
