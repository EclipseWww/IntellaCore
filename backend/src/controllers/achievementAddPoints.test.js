const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const mongoose = require('mongoose');

// 加积分：教师只能给自己任教班级（含共同执教、教学班）的学生加分，管理员不限
const TEACHER = '507f1f77bcf86cd799439011';
const CO = '507f1f77bcf86cd799439022';
const OTHER = '507f1f77bcf86cd799439033';
const MY_CLASS = '507f1f77bcf86cd7994390c1';
const ELECTIVE = '507f1f77bcf86cd7994390c2';
const OTHER_CLASS = '507f1f77bcf86cd7994390c3';
const MINE = '507f1f77bcf86cd7994390a1';
const MEMBER = '507f1f77bcf86cd7994390a2';
const STRANGER = '507f1f77bcf86cd7994390a3';
const logger = { info() {}, warn() {}, error() {}, debug() {} };
const response = () => ({ statusCode: 200, status(v) { this.statusCode = v; return this; }, json(v) { this.body = v; return this; } });

const classes = [
  { _id: MY_CLASS, teacher: TEACHER, coTeachers: [] },
  { _id: ELECTIVE, teacher: OTHER, coTeachers: [CO] },
  { _id: OTHER_CLASS, teacher: OTHER, coTeachers: [] }
];
const studentClasses = { [MINE]: [MY_CLASS], [MEMBER]: [OTHER_CLASS, ELECTIVE], [STRANGER]: [OTHER_CLASS] };

function matches(cls, q) {
  if (q.$and) return q.$and.every(part => matches(cls, part));
  if (q.$or) return q.$or.some(part => matches(cls, part));
  if (q._id) return q._id.$in.map(String).includes(cls._id);
  if (q.teacher) return String(q.teacher) === cls.teacher;
  if (q.coTeachers) return cls.coTeachers.includes(String(q.coTeachers));
  return false;
}

function setup() {
  const awarded = [];
  const all = {
    mongoose,
    '../utils/logger': logger,
    '../utils/pointPrecision': { roundPoints: v => v },
    '../services/teachingAccess': require('../services/teachingAccess'),
    '../services/classRoster': { classIdsOfStudent: async id => studentClasses[String(id)] || [] },
    '../models/Class': { exists: async q => (classes.some(c => matches(c, q)) ? { _id: 'x' } : null) },
    '../models/User': {},
    '../models/Achievement': {
      addPointTransaction: async (...args) => { awarded.push(args); return { totalPoints: 2 }; }
    }
  };
  const context = { module: { exports: {} }, require: name => all[name] || {}, console, Date, Map, Set, Number, String, Promise };
  context.exports = context.module.exports;
  vm.runInNewContext(fs.readFileSync(require.resolve('./achievementController'), 'utf8'), context);
  const call = async (user, body) => {
    const res = response();
    await context.module.exports.addPoints({ user, body }, res);
    return res;
  };
  return { call, awarded };
}

test('a teacher can award a student in their own class', async () => {
  const f = setup();
  const res = await f.call({ _id: TEACHER, role: 'teacher' }, { studentId: MINE, amount: 2, reason: '课堂抽问' });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(f.awarded, [[MINE, 2, 'system_reward', '课堂抽问']]);
});

test('a co-teacher can award an elective member', async () => {
  const f = setup();
  const res = await f.call({ _id: CO, role: 'teacher' }, { studentId: MEMBER, amount: 1 });
  assert.equal(res.statusCode, 200);
  assert.equal(f.awarded.length, 1);
});

test('a teacher cannot award a student of another class', async () => {
  const f = setup();
  for (const studentId of [STRANGER, MEMBER]) {
    const res = await f.call({ _id: TEACHER, role: 'teacher' }, { studentId, amount: 1 });
    assert.equal(res.statusCode, 403);
  }
  const unknown = await f.call({ _id: TEACHER, role: 'teacher' }, { studentId: '507f1f77bcf86cd7994390ff', amount: 1 });
  assert.equal(unknown.statusCode, 403);
  assert.equal(f.awarded.length, 0);
});

test('an admin can award any student; invalid ids are rejected', async () => {
  const f = setup();
  const res = await f.call({ _id: OTHER, role: 'admin' }, { studentId: STRANGER, amount: 1 });
  assert.equal(res.statusCode, 200);
  const bad = await f.call({ _id: OTHER, role: 'admin' }, { studentId: 'abc', amount: 1 });
  assert.equal(bad.statusCode, 400);
  assert.equal(f.awarded.length, 1);
});
