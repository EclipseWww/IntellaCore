const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const roleCheck = require('../middleware/roleCheck');
const teacherOnly = roleCheck(['teacher', 'admin']);
const classroomLayoutController = require('../controllers/classroomLayoutController');

/**
 * @swagger
 * /api/classroom-layouts:
 *   get:
 *     summary: 获取所有机房布局列表
 *     tags: [机房布局]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 成功返回机房布局列表
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   _id:
 *                     type: string
 *                   name:
 *                     type: string
 *                     description: 布局名称
 *                   rows:
 *                     type: integer
 *                     description: 行数
 *                   columns:
 *                     type: integer
 *                     description: 列数
 *                   description:
 *                     type: string
 *                     description: 布局描述
 *                   createdAt:
 *                     type: string
 *                     format: date-time
 *       401:
 *         description: 未授权
 *       500:
 *         description: 服务器错误
 */
// 电脑登记页（不需要登录，凭登记码）：登记码错误按 IP 计数，防止猜登记码
const registerLimiter = require('express-rate-limit')({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: false,
  legacyHeaders: false,
  validate: { trustProxy: false },
  keyGenerator: req => require('../utils/getClientIp').getClientIp(req),
  skipSuccessfulRequests: true,
  requestWasSuccessful: (req, res) => res.statusCode !== 404,
  handler: (req, res) => res.status(429).json({ message: '登记码错误次数过多，请 10 分钟后再试' })
});
router.get('/register/:code', registerLimiter, classroomLayoutController.getRegistration);
router.post('/register/:code', registerLimiter, classroomLayoutController.registerSeat);

router.get('/', auth, classroomLayoutController.getLayouts);

/**
 * @swagger
 * /api/classroom-layouts:
 *   post:
 *     summary: 创建新的机房布局
 *     tags: [机房布局]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - rows
 *               - columns
 *             properties:
 *               name:
 *                 type: string
 *                 description: 布局名称
 *               rows:
 *                 type: integer
 *                 description: 行数
 *               columns:
 *                 type: integer
 *                 description: 列数
 *               description:
 *                 type: string
 *                 description: 布局描述
 *               positions:
 *                 type: array
 *                 description: 座位位置配置
 *                 items:
 *                   type: object
 *                   properties:
 *                     row:
 *                       type: integer
 *                     column:
 *                       type: integer
 *                     disabled:
 *                       type: boolean
 *     responses:
 *       201:
 *         description: 成功创建机房布局
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 layout:
 *                   type: object
 *       400:
 *         description: 无效的请求数据
 *       401:
 *         description: 未授权
 *       500:
 *         description: 服务器错误
 */
router.post('/', auth, teacherOnly, classroomLayoutController.createLayout);

/**
 * @swagger
 * /api/classroom-layouts/{id}:
 *   get:
 *     summary: 获取单个机房布局详情
 *     tags: [机房布局]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: 机房布局ID
 *     responses:
 *       200:
 *         description: 成功返回机房布局详情
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 _id:
 *                   type: string
 *                 name:
 *                   type: string
 *                 rows:
 *                   type: integer
 *                 columns:
 *                   type: integer
 *                 description:
 *                   type: string
 *                 positions:
 *                   type: array
 *                   items:
 *                     type: object
 *                 createdAt:
 *                   type: string
 *                   format: date-time
 *       401:
 *         description: 未授权
 *       404:
 *         description: 未找到机房布局
 *       500:
 *         description: 服务器错误
 */
router.get('/:id', auth, teacherOnly, classroomLayoutController.getLayout);

/**
 * @swagger
 * /api/classroom-layouts/{id}:
 *   put:
 *     summary: 更新机房布局
 *     tags: [机房布局]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: 机房布局ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 description: 布局名称
 *               rows:
 *                 type: integer
 *                 description: 行数
 *               columns:
 *                 type: integer
 *                 description: 列数
 *               description:
 *                 type: string
 *                 description: 布局描述
 *               positions:
 *                 type: array
 *                 description: 座位位置配置
 *                 items:
 *                   type: object
 *     responses:
 *       200:
 *         description: 成功更新机房布局
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 layout:
 *                   type: object
 *       400:
 *         description: 无效的请求数据
 *       401:
 *         description: 未授权
 *       404:
 *         description: 未找到机房布局
 *       500:
 *         description: 服务器错误
 */
router.put('/:id', auth, teacherOnly, classroomLayoutController.updateLayout);

/**
 * @swagger
 * /api/classroom-layouts/{id}:
 *   delete:
 *     summary: 删除机房布局
 *     tags: [机房布局]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: 机房布局ID
 *     responses:
 *       200:
 *         description: 成功删除机房布局
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *       401:
 *         description: 未授权
 *       404:
 *         description: 未找到机房布局
 *       500:
 *         description: 服务器错误
 */
router.delete('/:id', auth, teacherOnly, classroomLayoutController.deleteLayout);

router.post('/:id/registration', auth, teacherOnly, classroomLayoutController.startRegistration);
router.delete('/:id/registration', auth, teacherOnly, classroomLayoutController.stopRegistration);
router.get('/:id/computers', auth, teacherOnly, classroomLayoutController.getComputers);
router.post('/:id/computers/confirm', auth, teacherOnly, classroomLayoutController.confirmComputers);

module.exports = router; 