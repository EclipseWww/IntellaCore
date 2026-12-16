const test = require('node:test');
const assert = require('node:assert/strict');
const EmailAccount = require('../models/EmailAccount');
const Email = require('../models/Email');
const Setting = require('../models/Setting');
const User = require('../models/User');
const roster = require('../services/classRoster');
const { sendEmail, sendBroadcast } = require('./emailController');

const response = () => ({ statusCode: 200, status(v) { this.statusCode = v; return this; }, json(v) { this.body = v; return this; } });
// multer 交给控制器的中文文件名是按 latin1 解码的
const file = { filename: '1-2.xlsx', originalname: Buffer.from('作业一.xlsx', 'utf8').toString('latin1'), size: 3, mimetype: 'application/octet-stream' };
const account = { userId: 'u2', emailAddress: 's@local', emailUsername: 's' };

function stub(t) {
  const saved = [];
  t.mock.method(Setting, 'findOne', async () => null);
  t.mock.method(EmailAccount, 'findOne', async () => ({ emailAddress: 't@local', emailUsername: 't' }));
  t.mock.method(EmailAccount, 'find', () => Object.assign(Promise.resolve([account]), { select: async () => [account] }));
  t.mock.method(User, 'findById', () => ({ select: async () => ({ name: '老师' }) }));
  t.mock.method(User, 'find', () => ({ select: async () => [{ _id: 'u2', name: '学生' }] }));
  t.mock.method(roster, 'findRoster', async () => [{ _id: 'u2', name: '学生' }]);
  t.mock.method(Email, 'insertMany', async docs => { saved.push(...docs); return docs; });
  return saved;
}

for (const [label, send, body] of [
  ['发送邮件', sendEmail, { to: 's@local', subject: '题', content: '文' }],
  ['群发邮件', sendBroadcast, { classId: 'c1', subject: '题', content: '文' }]
]) {
  test(`${label}：附件保留中文文件名`, async t => {
    const saved = stub(t);
    const res = response();
    await send({ user: { _id: 'u1', role: 'teacher' }, body, files: [file] }, res);
    assert.equal(res.statusCode, 200, res.body?.message);
    assert.ok(saved.length);
    for (const mail of saved) assert.equal(mail.attachments[0].originalName, '作业一.xlsx');
  });
}
