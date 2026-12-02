const mongoose = require('mongoose');

/**
 * 题库题目的修改记录：谁在什么时候创建、修改、删除、还原了题目，修改了哪些内容。
 * 每条记录对应题库中的一道题（question 指向题库里当前使用的题目，不是归档副本）。
 */
const questionChangeSchema = new mongoose.Schema({
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
  action: {
    type: String,
    enum: ['create', 'update', 'copy', 'delete', 'restore'],
    required: true
  },
  // 操作后的版本号
  version: { type: Number, default: null },
  // 题目已被测验使用时选择的更新方式：SYNC_ALL / PROTECT_SUBMITTED / CREATE_NEW
  updateMode: { type: String, default: null },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  // 修改的字段：修改前、修改后的内容（长文本截断保存）
  changes: [{
    _id: false,
    field: String,
    label: String,
    before: mongoose.Schema.Types.Mixed,
    after: mongoose.Schema.Types.Mixed
  }],
  // “另存为新题目”时互相指向：原题记录指向新题，新题的创建记录指向原题
  relatedQuestion: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', default: null },
  // 删除时题目是否被测验引用（被引用时只是移到回收站）
  note: { type: String, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });

questionChangeSchema.index({ question: 1, createdAt: -1 });

module.exports = mongoose.model('QuestionChange', questionChangeSchema);
