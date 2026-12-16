const express = require('express');
const router = express.Router();
const settingController = require('../controllers/settingController');
const auth = require('../middleware/auth');

/**
 * @swagger
 * /settings:
 *   get:
 *     tags:
 *       - 系统管理
 *       - 设置
 *     summary: 获取所有系统设置
 *     description: 获取所有可用的系统设置
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 成功返回系统设置
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               additionalProperties:
 *                 type: object
 *                 properties:
 *                   key:
 *                     type: string
 *                     description: 设置键名
 *                   value:
 *                     type: string
 *                     description: 设置值
 *                   description:
 *                     type: string
 *                     description: 设置描述
 *       401:
 *         description: 未授权访问
 */
router.get('/', auth, settingController.getAllSettings);

/**
 * @swagger
 * /settings/system-stats:
 *   get:
 *     tags:
 *       - 系统管理
 *       - 设置
 *     summary: 获取系统统计信息
 *     description: 获取系统的统计信息，包括用户数量、课程数量等，仅限管理员和教师访问
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 成功返回系统统计信息
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 totalUsers:
 *                   type: number
 *                   description: 总用户数
 *                 totalStudents:
 *                   type: number
 *                   description: 学生数量
 *                 totalTeachers:
 *                   type: number
 *                   description: 教师数量
 *                 totalCourses:
 *                   type: number
 *                   description: 课程数量
 *                 totalClasses:
 *                   type: number
 *                   description: 班级数量
 *                 totalAssignments:
 *                   type: number
 *                   description: 作业数量
 *                 totalQuizzes:
 *                   type: number
 *                   description: 测验数量
 *                 diskUsage:
 *                   type: object
 *                   properties:
 *                     total:
 *                       type: number
 *                       description: 总存储空间（字节）
 *                     used:
 *                       type: number
 *                       description: 已使用空间（字节）
 *                     free:
 *                       type: number
 *                       description: 可用空间（字节）
 *       401:
 *         description: 未授权访问
 *       403:
 *         description: 权限不足
 */
router.get('/system-stats', auth, (req, res, next) => {
  if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
    return res.status(403).json({ message: '权限不足' });
  }
  next();
}, settingController.getSystemStats);

const adminOnly = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ message: '仅管理员可以操作' }));

/**
 * @swagger
 * /settings/resource-file-types:
 *   get:
 *     tags:
 *       - 设置
 *     summary: 教师可上传的学习资源类型
 *     description: 返回当前允许的扩展名（管理员未设置时为默认列表）、默认列表和始终禁止的类型。修改用 PUT /settings/resource.allowedExtensions（仅管理员）
 *     security:
 *       - bearerAuth: []
 *   delete:
 *     tags:
 *       - 设置
 *     summary: 恢复默认的学习资源类型（仅管理员）
 *     security:
 *       - bearerAuth: []
 */
// 界面皮肤：自己的（教师）或所在班级负责教师的（学生）；登录页按所选班级读取，不需要登录
router.get('/ui-skin', auth, settingController.getMySkin);
router.put('/ui-skin', auth, settingController.updateMySkin);
router.post('/ui-skin/custom/unlock', auth, settingController.unlockCustomSkin);
router.put('/ui-skin/custom', auth, settingController.saveCustomSkin);
router.get('/ui-skin/stats', auth, (req, res, next) => (
  ['teacher', 'admin'].includes(req.user.role) ? next() : res.status(403).json({ message: '没有权限' })
), settingController.getSkinStats);

// 网站名称、学校名称和图标：登录页和浏览器标签页要用，不需要登录
router.get('/site-branding', settingController.getSiteBranding);
router.get('/site-icon', settingController.getSiteIcon);

// 系统时间校对（仅管理员）
router.get('/system-time', auth, adminOnly, settingController.getSystemTime);
router.post('/system-time/network-check', auth, adminOnly, settingController.checkNetworkTime);
router.put('/system-time', auth, adminOnly, settingController.calibrateSystemTime);

// 测试 AI 设置（仅管理员）：可传入尚未保存的 baseUrl/apiKey/model
router.post('/ai/test', auth, adminOnly, settingController.testAI);

router.get('/resource-file-types', auth, settingController.getResourceFileTypes);
router.delete('/resource-file-types', auth, adminOnly, settingController.resetResourceFileTypes);

/**
 * @swagger
 * /settings/{key}:
 *   get:
 *     tags:
 *       - 系统管理
 *       - 设置
 *     summary: 获取单个设置
 *     description: 根据键名获取特定的系统设置
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: key
 *         required: true
 *         schema:
 *           type: string
 *         description: 设置键名
 *     responses:
 *       200:
 *         description: 成功返回设置
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 key:
 *                   type: string
 *                   description: 设置键名
 *                 value:
 *                   type: string
 *                   description: 设置值
 *                 description:
 *                   type: string
 *                   description: 设置描述
 *       401:
 *         description: 未授权访问
 *       404:
 *         description: 设置不存在
 */
router.get('/:key', auth, settingController.getSetting);

/**
 * @swagger
 * /settings/{key}:
 *   put:
 *     tags:
 *       - 系统管理
 *       - 设置
 *     summary: 更新设置
 *     description: 更新特定的系统设置，仅限教师权限
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: key
 *         required: true
 *         schema:
 *           type: string
 *         description: 设置键名
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - value
 *             properties:
 *               value:
 *                 type: string
 *                 description: 新的设置值
 *               description:
 *                 type: string
 *                 description: 设置描述（可选）
 *     responses:
 *       200:
 *         description: 设置更新成功
 *       400:
 *         description: 请求参数错误
 *       401:
 *         description: 未授权访问
 *       403:
 *         description: 权限不足
 *       404:
 *         description: 设置不存在
 */
router.put('/:key', auth, (req, res, next) => {
  if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
    return res.status(403).json({ message: '权限不足' });
  }
  next();
}, settingController.updateSetting);

module.exports = router;
