const { test } = require('node:test');
const assert = require('node:assert/strict');
const examsys = require('./examsysController');

const { matchStudent, identityKeys, identityKeyOf, ipCache } = examsys._test;

test('identityKeys prioritizes studentNumber, then name+ip, name, ip', () => {
  assert.deepEqual(
    identityKeys({ studentNumber: 'E001', name: '张 三', ip: '::ffff:10.0.0.5' }),
    ['num:E001', 'nameip:张三|10.0.0.5', 'name:张三', 'ip:10.0.0.5']
  );
  assert.equal(identityKeyOf({ name: '李四', ip: '10.0.0.6' }), 'nameip:李四|10.0.0.6');
});

test('matchStudent matches by manual binding, unique name, username, and IP fallback', async () => {
  const students = new Map([
    ['u1', { name: '张三', seat: 'A1', username: '20240101' }],
    ['u2', { name: '王五', seat: 'A2', username: '20240102' }],
    ['u3', { name: '王五', seat: 'A3', username: '20240103' }]
  ]);

  // 1. 唯一姓名直接匹配
  const byName = await matchStudent({ name: '张 三', studentNumber: 'E999', ip: '10.0.0.10' }, 'c1', students);
  assert.equal(byName.uid, 'u1');
  assert.equal(byName.matchBy, 'name');

  // 2. 手动关联优先于姓名/考号
  const bindings = new Map([['num:E999', 'u2']]);
  const manual = await matchStudent({ name: '张三', studentNumber: 'E999', ip: '10.0.0.10' }, 'c1', students, bindings);
  assert.equal(manual.uid, 'u2');
  assert.equal(manual.matchBy, 'manual');

  // 3. 姓名对不上但考号与平台用户名一致
  const byUsername = await matchStudent({ name: '别名', studentNumber: '20240101', ip: '' }, 'c1', students);
  assert.equal(byUsername.uid, 'u1');
  assert.equal(byUsername.matchBy, 'username');

  // 4. 重名通过缓存的登录 IP 消歧
  ipCache.set('c1', {
    at: Date.now(),
    value: new Map([
      ['10.0.0.2', ['u2']],
      ['10.0.0.3', ['u3']]
    ])
  });
  const byIp = await matchStudent({ name: '王五', studentNumber: 'E003', ip: '::ffff:10.0.0.3' }, 'c1', students);
  assert.equal(byIp.uid, 'u3');
  assert.equal(byIp.matchBy, 'ip');

  // 5. 都对不上返回 null
  const miss = await matchStudent({ name: '王五', studentNumber: 'E004', ip: '10.0.0.99' }, 'c1', students);
  assert.equal(miss.uid, null);
  assert.equal(miss.matchBy, null);
  ipCache.delete('c1');
});
