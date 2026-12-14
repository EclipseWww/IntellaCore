const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const roleCheck = require('../middleware/roleCheck');
const { uploadErrorResponse } = require('../middleware/uploadErrors');
const multer = require('multer');
const htmlProjectController = require('../controllers/htmlProjectController');
const htmlAssetController = require('../controllers/htmlAssetController');
const { MAX_UPLOAD_BYTES } = require('../services/htmlAssets');

// 素材先放内存，按文件内容判断类型后再写盘
const assetUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
function receiveAsset(req, res, next) {
    assetUpload.single('file')(req, res, (err) => {
        if (!err) return next();
        const message = err.code === 'LIMIT_FILE_SIZE'
            ? `文件不能超过 ${MAX_UPLOAD_BYTES / 1024 / 1024}MB`
            : uploadErrorResponse(err)?.message || '上传失败';
        res.status(400).json({ success: false, message });
    });
}

/**
 * 不需要登录的地址单独放在 publicRouter，在 app.js 中挂到 /api 下其他路由之前：
 * resourceRoutes、aiGradeRoutes 挂在 /api 上并对之后的所有 /api 请求要求登录，
 * 放在它们后面时 <img>、<video> 读取素材（带不上登录信息）会被拒绝（“请先登录”）。
 */
const publicRouter = express.Router();

// 作品列表：未登录只看到“所有人可见”的作品；带了登录信息时按查看者的班级和年级过滤
const optionalAuth = (req, res, next) => (req.header('Authorization') || req.query.token ? auth(req, res, next) : next());
publicRouter.get('/published', optionalAuth, htmlProjectController.getPublishedProjects);

// 网页中引用的素材文件：<img>、<video> 请求带不上登录信息，不需要登录
publicRouter.get('/:id/files/:name', htmlAssetController.serveAsset);
// 学生还没保存网页时，预览中引用的 HTML 活动公共素材
publicRouter.get('/activity-files/:lessonId/:activityId/:name', htmlAssetController.serveActivityAsset);

// View a published project (public) - MOVED to protected to allow creator access
// router.get('/published/:id', htmlProjectController.viewPublishedProject);

// Protected routes (auth required)
router.use(auth);

// 网页素材：列表、上传、删除（只能管理自己的网页）
router.get('/:id/assets', htmlAssetController.listAssets);
router.post('/:id/assets', receiveAsset, htmlAssetController.uploadAsset);
router.delete('/:id/assets/:name', htmlAssetController.deleteAsset);

// View a published project (or own unpublished project)
router.get('/published/:id', htmlProjectController.viewPublishedProject);

// Create a new HTML project
router.post('/', htmlProjectController.createProject);

// Get all projects for current user
router.get('/', htmlProjectController.getProjects);

// Get a single project
router.get('/:id', htmlProjectController.getProject);

// Update a project
router.put('/:id', htmlProjectController.updateProject);

// Delete a project
router.delete('/:id', htmlProjectController.deleteProject);

// Publish a project
router.put('/:id/publish', htmlProjectController.publishProject);

// Unpublish a project
router.put('/:id/unpublish', htmlProjectController.unpublishProject);

// 修改已发布作品的可见范围
router.put('/:id/publish-scope', htmlProjectController.changePublishScope);

// 课时页面中的 HTML 活动：获取 / 保存当前学生在该活动里的网页
router.get('/activity/:lessonId/:activityId', htmlProjectController.getActivityProject);
router.put('/activity/:lessonId/:activityId', htmlProjectController.saveActivityProject);

// HTML 活动的公共素材：所有人可查看列表，课程的老师可上传、删除
router.get('/activity/:lessonId/:activityId/assets', htmlAssetController.listActivityAssets);
router.post('/activity/:lessonId/:activityId/assets', roleCheck(['teacher', 'admin']), receiveAsset, htmlAssetController.uploadActivityAsset);
router.delete('/activity/:lessonId/:activityId/assets/:name', roleCheck(['teacher', 'admin']), htmlAssetController.deleteActivityAsset);

// Link project to assignment
router.put('/:id/link-assignment', htmlProjectController.linkAssignment);

// Teacher publish a project (no points/quota)
router.put('/:id/teacher-publish', htmlProjectController.teacherPublishProject);

// Get projects for a specific assignment (Teacher view)
// 返回该作业下所有学生的作品代码（含未发布），仅教师/管理员可查看
router.get('/assignment/:lessonId/:activityId', roleCheck(['teacher', 'admin']), htmlProjectController.getProjectsByLesson);

module.exports = router;
module.exports.publicRouter = publicRouter;

