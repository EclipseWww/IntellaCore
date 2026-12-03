const mongoose = require('mongoose');

/**
 * 教师给课时中 HTML 活动上传的公共素材：显示在该活动每个学生的素材库中，计入学生的素材额度。
 * 单独存放（不放在课时文档里），保存课时时不会被覆盖。
 * 删除只做标记（文件保留），学生已提交的网页仍能显示。
 */
const htmlActivityAssetSchema = new mongoose.Schema({
    lesson: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', required: true },
    activityId: { type: String, required: true },
    name: { type: String, required: true },
    storedName: { type: String, required: true },
    kind: { type: String, enum: ['image', 'video', 'audio'], required: true },
    mime: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedAt: { type: Date, default: Date.now },
    deleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null }
});

htmlActivityAssetSchema.index({ lesson: 1, activityId: 1 });
// 同一活动中未删除的素材不能重名
htmlActivityAssetSchema.index(
    { lesson: 1, activityId: 1, name: 1 },
    { unique: true, partialFilterExpression: { deleted: false } }
);

module.exports = mongoose.model('HtmlActivityAsset', htmlActivityAssetSchema);
