const test = require('node:test');
const assert = require('node:assert/strict');
const LessonSession = require('../models/LessonSession');
const svc = require('../services/scheduleService');
const c = require('./scheduleController');
const { response } = require('../testing/reviewTestSupport');

const ID = '64b000000000000000000001';
async function run({ status = 'completed', occ }) {
  const orig = [LessonSession.findOne, svc.findOccurrence];
  let deleted = false;
  let filter;
  LessonSession.findOne = async f => {
    filter = f;
    return { _id: ID, class: 'c1', date: '2026-12-18', period: 2, status, deleteOne: async () => { deleted = true; } };
  };
  svc.findOccurrence = async () => occ;
  const res = response();
  try {
    await c.deleteExtraSession({ params: { id: ID }, user: { _id: 't1' } }, res);
  } finally { [LessonSession.findOne, svc.findOccurrence] = orig; }
  return { res, deleted, filter };
}

test('课表外的课节可以删除，只查本人的课节', async () => {
  const { res, deleted, filter } = await run({ occ: { source: 'extra' } });
  assert.equal(res.statusCode, 200);
  assert.equal(deleted, true);
  assert.deepEqual(filter, { _id: ID, teacher: 't1' });
});

test('课表上的课节不能删除', async () => {
  for (const source of ['slot', 'adjust']) {
    const { res, deleted } = await run({ occ: { source } });
    assert.equal(res.statusCode, 409);
    assert.equal(deleted, false);
  }
});

test('正在上的课要先下课', async () => {
  const { res, deleted } = await run({ status: 'in_progress', occ: { source: 'extra' } });
  assert.equal(res.statusCode, 409);
  assert.equal(deleted, false);
});
