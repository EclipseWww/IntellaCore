const express = require('express');
const auth = require('../middleware/auth');
const roleCheck = require('../middleware/roleCheck');
const aiUsage = require('../controllers/aiUsageController');

// AI 用量统计（教师看任教班级学生，管理员看全校）
const router = express.Router();
router.get('/summary', auth, roleCheck(['teacher', 'admin']), aiUsage.summary);
router.get('/records', auth, roleCheck(['teacher', 'admin']), aiUsage.records);

module.exports = router;
