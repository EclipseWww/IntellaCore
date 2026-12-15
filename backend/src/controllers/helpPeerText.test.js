const test = require('node:test');
const assert = require('node:assert/strict');
const help = require('./helpController');

const { peerText, studentState } = help._internal;

test('peerText: classmates only see the chosen skills, never the note or free text', () => {
  assert.equal(peerText({ skills: ['筛选', '图表'], note: '王敬涵', text: '筛选、图表：王敬涵' }), '筛选、图表');
  assert.equal(peerText({ skills: [], note: '6767', text: '6767' }), '');
  assert.equal(peerText({ text: '老版本没有知识点' }), '');
});

test('studentState: offer and helping cards hide notes; my own request keeps the full text', () => {
  const now = Date.now();
  const cls = { isInClass: true, settings: { enabled: true, peerEnabled: true, types: ['spreadsheet'], offerSeconds: 15 } };
  const base = { activityTitle: '任务1', skills: ['筛选'], note: '请线下到H3帮助', text: '筛选：请线下到H3帮助', createdAt: new Date(now) };
  const active = [
    { ...base, _id: 'r1', student: 'u2', studentName: '甲', seat: 'H3', status: 'open', offer: { helper: 'u1', points: 50, basis: 'done', expiresAt: new Date(now + 10000) } },
    { ...base, _id: 'r2', student: 'u3', studentName: '乙', seat: 'H4', status: 'helping', helper: 'u1', points: 50 },
    { ...base, _id: 'r3', student: 'u1', studentName: '我', seat: 'G4', status: 'open', offer: null }
  ];
  const s = studentState({ uid: 'u1', cls, active, now });
  assert.equal(s.offer.text, '筛选');
  assert.equal(s.helping.text, '筛选');
  assert.equal(s.mine.text, '筛选：请线下到H3帮助');
});
