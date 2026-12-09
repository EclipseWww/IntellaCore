const test = require('node:test');
const assert = require('node:assert/strict');
const branding = require('./siteBranding');

const png = `data:image/png;base64,${Buffer.from('fake-png').toString('base64')}`;

test('site names are trimmed, limited and empty means default', () => {
  assert.deepEqual(branding.normalize('site.name', '  智慧  课堂 '), { value: '智慧 课堂' });
  assert.deepEqual(branding.normalize('site.name', ''), { value: '' });
  assert.ok(branding.normalize('site.name', '字'.repeat(31)).error);
  assert.ok(branding.normalize('site.schoolName', '字'.repeat(41)).error);
  assert.ok(branding.normalize('site.name', 123).error);
});

test('icon must be a small image data URL', () => {
  assert.deepEqual(branding.normalize('site.icon', png), { value: png });
  assert.ok(branding.normalize('site.icon', 'data:text/html;base64,PGgxPg==').error);
  assert.ok(branding.normalize('site.icon', 'https://example.com/a.png').error);
  const big = `data:image/png;base64,${Buffer.alloc(branding.MAX_ICON_BYTES + 1).toString('base64')}`;
  assert.ok(branding.normalize('site.icon', big).error);
});

test('branding falls back to defaults and versions the icon url', async () => {
  const empty = { find: async () => [] };
  assert.deepEqual(await branding.getBranding(empty), {
    siteName: branding.DEFAULT_SITE_NAME, schoolName: branding.DEFAULT_SCHOOL_NAME, iconUrl: null
  });
  const Setting = { find: async () => [
    { key: 'site.name', value: '智慧课堂' },
    { key: 'site.icon', value: png, updatedAt: new Date(1000) }
  ] };
  assert.deepEqual(await branding.getBranding(Setting), {
    siteName: '智慧课堂', schoolName: branding.DEFAULT_SCHOOL_NAME, iconUrl: '/api/settings/site-icon?v=1000'
  });
});
