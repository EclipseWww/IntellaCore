const express = require('express');
const auth = require('../middleware/auth');
const help = require('../controllers/helpController');
const examsys = require('../controllers/examsysController');

// 课堂举手求助（学生、教师权限在控制器内检查）
const router = express.Router();
router.use(auth);

router.get('/me', help.me);
router.get('/tags', help.tags);
router.get('/mastery/me', help.myMastery);
router.post('/', help.create);
router.post('/notices/:id/read', help.readNotice);

router.get('/exam-papers', examsys.teacherPapers);
router.get('/exam-activity/:lessonId/:activityId', examsys.activityStatus);
router.post('/exam-activity/:lessonId/:activityId/launch', examsys.launch);
router.get('/exam-activity/:lessonId/:activityId/review', examsys.activityReview);
router.get('/exam-activity/:lessonId/:activityId/manual/:studentId', examsys.manualEntry);
router.put('/exam-activity/:lessonId/:activityId/manual/:studentId', examsys.saveManualEntry);
router.delete('/exam-activity/:lessonId/:activityId/manual/:studentId', examsys.deleteManualEntry);
router.get('/settings', help.settingsList);
router.put('/settings', help.batchSettings);
router.get('/class/:classId', help.classList);
router.get('/class/:classId/stats', help.stats);
router.get('/class/:classId/paths', help.paths);
router.get('/class/:classId/mastery', help.mastery);
router.get('/class/:classId/records', help.records);
router.post('/class/:classId/exam-bind', help.examBind);
router.put('/class/:classId/settings', help.updateSettings);
router.post('/class/:classId/batch-done', help.batchDone);
router.post('/class/:classId/notices', help.sendNotice);
router.post('/class/:classId/notices/:id/revoke', help.revokeNotice);
router.get('/class/:classId/tags', help.tagGroups);
router.post('/class/:classId/tags/suggest', help.suggestTags);
router.post('/class/:classId/tags/apply', help.applyTags);

router.post('/:id/cancel', help.cancel);
router.post('/:id/resolve', help.resolve);
router.post('/:id/accept', help.accept);
router.post('/:id/decline', help.decline);
router.post('/:id/finish', help.finish);
router.post('/:id/abandon', help.abandon);
router.post('/:id/take', help.take);
router.post('/:id/done', help.done);
router.post('/:id/close', help.close);
router.put('/:id/tag', help.setTag);
router.post('/:id/revoke', help.revoke);
router.get('/:id/timeline', help.timeline);

module.exports = router;
