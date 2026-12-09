const test = require('node:test');
const assert = require('node:assert/strict');

test('clock offset shifts current time only and keeps Date semantics', () => {
  const RealDate = Date;
  const clock = require('./clock');
  try {
    clock.setOffset(0);
    assert.equal(global.Date, RealDate, '偏移为 0 时不替换 Date');

    clock.setOffset(3600 * 1000);
    const host = clock.hostNow();
    assert.ok(Math.abs(Date.now() - host - 3600 * 1000) < 50);
    assert.ok(Math.abs(new Date().getTime() - host - 3600 * 1000) < 50);
    assert.ok(new Date() instanceof Date);
    assert.ok(new Date() instanceof RealDate);
    assert.equal(typeof Date(), 'string');
    // 带参数构造、parse、UTC 不受影响
    assert.equal(new Date(0).getTime(), 0);
    assert.equal(new Date(2026, 0, 2).getFullYear(), 2026);
    assert.equal(Date.parse('2026-01-01T00:00:00Z'), RealDate.parse('2026-01-01T00:00:00Z'));
    assert.equal(Date.UTC(2026, 0, 1), RealDate.UTC(2026, 0, 1));
    class Sub extends Date { tag() { return 'sub'; } }
    assert.equal(new Sub().tag(), 'sub');
    assert.ok(Math.abs(new Sub().getTime() - clock.hostNow() - 3600 * 1000) < 50);

    clock.setOffset(0);
    assert.ok(Math.abs(Date.now() - clock.hostNow()) < 50);
    assert.throws(() => clock.setOffset(400 * 24 * 3600 * 1000));
  } finally {
    clock.setOffset(0);
    global.Date = RealDate;
  }
});
