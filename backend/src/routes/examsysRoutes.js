const express = require('express');
const examsys = require('../controllers/examsysController');

// 考试系统（itexamsys）教师端调用：用教师生成的密钥（X-Exam-Key）认证，不用登录令牌
const router = express.Router();

router.get('/ping', examsys.keyAuth, examsys.ping);
router.post('/sync', examsys.keyAuth, examsys.sync);
router.post('/bind', examsys.keyAuth, examsys.bind);
router.post('/papers', examsys.keyAuth, examsys.papers);
router.post('/redeem', examsys.keyAuth, examsys.redeem);

module.exports = router;
