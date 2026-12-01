const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const roleCheck = require('../middleware/roleCheck');
const htmlProjectController = require('../controllers/htmlProjectController');

// Public routes (no auth required)
// Get all published projects
router.get('/published', htmlProjectController.getPublishedProjects);

// View a published project (public) - MOVED to protected to allow creator access
// router.get('/published/:id', htmlProjectController.viewPublishedProject);

// Protected routes (auth required)
router.use(auth);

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

// 课时页面中的 HTML 活动：获取 / 保存当前学生在该活动里的网页
router.get('/activity/:lessonId/:activityId', htmlProjectController.getActivityProject);
router.put('/activity/:lessonId/:activityId', htmlProjectController.saveActivityProject);

// Link project to assignment
router.put('/:id/link-assignment', htmlProjectController.linkAssignment);

// Teacher publish a project (no points/quota)
router.put('/:id/teacher-publish', htmlProjectController.teacherPublishProject);

// Get projects for a specific assignment (Teacher view)
// 返回该作业下所有学生的作品代码（含未发布），仅教师/管理员可查看
router.get('/assignment/:lessonId/:activityId', roleCheck(['teacher', 'admin']), htmlProjectController.getProjectsByLesson);

module.exports = router;

