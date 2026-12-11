const test = require('node:test');
const assert = require('node:assert/strict');

/**
 * 检查真实 app 的全部接口：除了下面列出的公开接口，每个接口都必须自己要求登录
 * （挂载时写 auth、所在路由文件里 router.use(auth)，或在路由上写 auth）。
 * 并且挂在 /api 根上的路由文件不能用 router.use(auth)——那会让之后挂载的所有 /api 接口都要求登录，
 * 本应公开的接口（如 <img> 读取的网页素材）会被拒绝，也掩盖了忘记写 auth 的接口。
 */
process.env.APP_NO_START = '1';
process.env.PORT = process.env.PORT || '5003';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const app = require('../app');
const auth = require('../middleware/auth');

// 不需要登录的接口：新增公开接口时在这里登记
const PUBLIC = new Set([
  'GET /api/health',
  'GET /api/auth/initialization',
  'POST /api/auth/initialization',
  'POST /api/auth/register',
  'POST /api/auth/login',
  'GET /api/classes/available',
  'GET /api/classes/login-context',
  'GET /api/classes/:classId/students',
  'GET /api/settings/ui-skin/class/:classId',
  'GET /api/settings/site-branding',
  'GET /api/settings/site-icon',
  'GET /api/classroom-layout/register/:code',
  'POST /api/classroom-layout/register/:code',
  'GET /api/html-projects/published',
  'GET /api/html-projects/:id/files/:name',
  'GET /api/html-projects/activity-files/:lessonId/:activityId/:name',
  'POST /api/login-requests/request',
  'GET /api/login-requests/status/:id',
  'GET /api/games/cover/:gameId',
  'GET /api/games/play/_alive',
  'GET /api/games/play/_save',
  'PUT /api/games/play/_save',
  'GET /api/games/play/:gameId/*',
  'GET /api/games/play/:gameId',
  // 考试系统教师端：用教师生成的密钥（X-Exam-Key）认证
  'GET /api/examsys/ping',
  'POST /api/examsys/sync',
  'POST /api/examsys/bind',
  'POST /api/examsys/papers',
  'POST /api/examsys/redeem',
  'OPTIONS *'
]);

// 由 Express 4 的挂载正则还原出路径（/api/quiz、/api/classes/:classId 等）
function pathOf(layer) {
  if (layer.route) return layer.route.path;
  if (layer.regexp.fast_slash) return '';
  let p = layer.regexp.source
    .replace(/^\^/, '')
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/i, '')
    .replace(/\\\//g, '/');
  (layer.keys || []).forEach(key => { p = p.replace('(?:([^\\/]+?))', ':' + key.name); });
  return p;
}

function collectRoutes() {
  const routes = [];
  const rootRouterAuth = [];
  function walk(stack, prefix, inheritedAuth) {
    let routerAuth = false;
    for (const layer of stack) {
      const full = prefix + pathOf(layer);
      if (layer.route) {
        const hasAuth = inheritedAuth || routerAuth || layer.route.stack.some(s => s.handle === auth);
        for (const method of Object.keys(layer.route.methods)) {
          routes.push({ key: `${method.toUpperCase()} ${full}`, hasAuth });
        }
      } else if (layer.handle && layer.handle.stack) {
        walk(layer.handle.stack, full, inheritedAuth || routerAuth);
      } else if (layer.handle === auth) {
        routerAuth = true;
        if (prefix === '/api' && pathOf(layer) === '') rootRouterAuth.push(prefix);
      }
    }
  }
  // 顶层的 app.use('/api/x', auth, router)：auth 是同一路径前面单独的一层
  const authedMounts = new Set();
  for (const layer of app._router.stack) {
    const p = pathOf(layer);
    if (layer.handle === auth) { authedMounts.add(p); continue; }
    if (layer.handle && layer.handle.stack) walk(layer.handle.stack, p, authedMounts.has(p));
    else if (layer.route) walk([layer], '', false);
  }
  return { routes, rootRouterAuth };
}

test('除公开接口外，每个接口都自己要求登录', () => {
  const { routes } = collectRoutes();
  assert.ok(routes.length > 300, `只找到 ${routes.length} 个接口，路由表解析可能有误`);
  const missing = routes.filter(r => !r.hasAuth && !PUBLIC.has(r.key)).map(r => r.key);
  assert.deepEqual(missing, [], `这些接口没有要求登录：\n${missing.join('\n')}`);
});

test('公开接口清单与实际一致（公开接口不能被意外加上登录）', () => {
  const { routes } = collectRoutes();
  const keys = new Set(routes.map(r => r.key));
  for (const key of PUBLIC) assert.ok(keys.has(key), `公开接口不存在：${key}`);
  const lockedPublic = routes.filter(r => PUBLIC.has(r.key) && r.hasAuth && r.key !== 'GET /api/html-projects/published').map(r => r.key);
  assert.deepEqual(lockedPublic, []);
});

test('挂在 /api 根上的路由文件不使用 router.use(auth)', () => {
  assert.deepEqual(collectRoutes().rootRouterAuth, []);
});
