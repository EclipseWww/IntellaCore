const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanText, expiryFor, studentView, teacherView } = require('./classNotices');

const t0 = new Date('2026-12-18T02:00:00Z').getTime();

test('cleanText: trims and collapses blank lines, keeps single line breaks', () => {
  assert.equal(cleanText('  请保存作品\r\n\r\n\r\n再提交  '), '请保存作品\n\n再提交');
  assert.equal(cleanText(null), '');
});

test('expiryFor: lesson end first, then the class end time, otherwise 45 minutes; never under 5 minutes', () => {
  assert.equal(expiryFor({ sessionEndAt: new Date(t0 + 30 * 60e3), scheduledEndTime: new Date(t0 + 40 * 60e3), now: t0 }).getTime(), t0 + 30 * 60e3);
  assert.equal(expiryFor({ scheduledEndTime: new Date(t0 + 40 * 60e3), now: t0 }).getTime(), t0 + 40 * 60e3);
  assert.equal(expiryFor({ now: t0 }).getTime(), t0 + 45 * 60e3);
  // 拖堂时下课时间已过：仍给 5 分钟
  assert.equal(expiryFor({ sessionEndAt: new Date(t0 - 60e3), now: t0 }).getTime(), t0 + 5 * 60e3);
});

const notices = [
  { _id: 'n2', text: '还剩 5 分钟', createdAt: new Date(t0 + 2000), readBy: [] },
  { _id: 'n1', text: '请保存作品', createdAt: new Date(t0 + 1000), readBy: ['u1', 'u2'] },
  { _id: 'n3', text: '发错了', createdAt: new Date(t0 + 3000), readBy: [], revokedAt: new Date(t0 + 4000) }
];

test('studentView: oldest first, revoked hidden, read flag is per student', () => {
  assert.deepEqual(studentView(notices, 'u1'), [
    { _id: 'n1', text: '请保存作品', at: t0 + 1000, read: true },
    { _id: 'n2', text: '还剩 5 分钟', at: t0 + 2000, read: false }
  ]);
  assert.equal(studentView(notices, 'u3')[0].read, false);
});

test('teacherView: newest first with read counts out of the roster', () => {
  assert.deepEqual(teacherView(notices, 40), [
    { _id: 'n2', text: '还剩 5 分钟', at: t0 + 2000, readCount: 0, total: 40 },
    { _id: 'n1', text: '请保存作品', at: t0 + 1000, readCount: 2, total: 40 }
  ]);
});
