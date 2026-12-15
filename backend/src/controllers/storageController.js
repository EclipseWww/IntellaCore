const Lesson = require('../models/Lesson');
const uploadStorage = require('../services/uploadStorage');
const logger = require('../utils/logger');

// 存储整理：合并内容相同的文件、删除没有课时再用的批阅文件（由维护任务在后台运行）

exports.previewOptimize = async (req, res) => {
    try {
        res.json({ success: true, data: await uploadStorage.preview(Lesson) });
    } catch (error) {
        logger.error('预览存储整理失败', { error: error.message, stack: error.stack });
        res.status(500).json({ success: false, message: '检查存储失败' });
    }
};

exports.optimize = async (req, res) => {
    try {
        const result = await uploadStorage.optimize(Lesson);
        logger.info('存储整理完成', result);
        require('./settingController').invalidateStats();
        res.json({ success: true, data: result });
    } catch (error) {
        logger.error('存储整理失败', { error: error.message, stack: error.stack });
        res.status(500).json({ success: false, message: '整理存储失败' });
    }
};
