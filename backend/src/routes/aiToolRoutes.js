const express = require('express');
const auth = require('../middleware/auth');
const roleCheck = require('../middleware/roleCheck');
const aiTool = require('../controllers/aiToolController');

// AI 工具：教师上传的 HTML 网页，通过 /:id/chat 调用系统配置的大模型
const router = express.Router();
const staff = roleCheck(['teacher', 'admin']);

router.get('/', auth, aiTool.list);
router.post('/', auth, staff, aiTool.create);
router.get('/:id', auth, aiTool.get);
router.put('/:id', auth, staff, aiTool.update);
router.delete('/:id', auth, staff, aiTool.remove);
router.post('/:id/chat', auth, aiTool.chat);

module.exports = router;
