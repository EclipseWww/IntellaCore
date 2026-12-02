const mongoose = require('mongoose');

const HtmlProjectSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        default: '未命名网页'
    },
    code: {
        type: String,
        default: `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>我的网页</title>
</head>
<body>
    <h1>Hello World</h1>
    <p>这是我的第一个网页！</p>
</body>
</html>`
    },
    creator: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    description: {
        type: String,
        default: ''
    },
    // 发布相关
    isPublished: {
        type: Boolean,
        default: false
    },
    publishedAt: {
        type: Date,
        default: null
    },
    // 发布范围：class 本班可见、grade 本年级可见、all 所有人可见（旧作品没有该字段，按 all 处理）
    publishScope: {
        type: String,
        enum: ['class', 'grade', 'all'],
        default: 'all'
    },
    // 发布时作者所在的行政班和年级（入学年份），用来判断谁能看到
    publishClass: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Class',
        default: null
    },
    publishGrade: {
        type: Number,
        default: null
    },
    viewCount: {
        type: Number,
        default: 0
    },
    thumbnail: {
        type: String,
        default: ''
    },
    // 代码版本号：每次保存代码加 1。保存时带上编辑开始时的版本号，
    // 不一致说明在别的窗口或电脑上改过，拒绝覆盖（返回 409）
    revision: {
        type: Number,
        default: 0
    },
    // 素材（图片、视频、音频）：网页里用 name 引用，文件存在 uploads/html-assets/<网页ID>/<storedName>
    assets: [{
        _id: false,
        name: { type: String, required: true },
        storedName: { type: String, required: true },
        kind: { type: String, enum: ['image', 'video', 'audio'], required: true },
        mime: { type: String, required: true },
        size: { type: Number, required: true },
        uploadedAt: { type: Date, default: Date.now },
        // 提交过作业后删除素材只做标记，文件保留，教师批阅时网页仍能显示
        deleted: { type: Boolean, default: false }
    }],
    // 磁盘上该网页素材的总字节数（含标记删除的），用于限制总量
    assetBytes: {
        type: Number,
        default: 0
    },
    // 作业关联
    linkedAssignment: {
        course: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Course'
        },
        unit: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'CourseUnit'
        },
        lesson: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Lesson'
        },
        activityId: String,
        submittedAt: Date,
        // 提交时的代码：学生提交后继续修改，教师批阅看到的仍是提交的版本
        submittedCode: String
    }
}, {
    timestamps: true
});

// Index for faster queries
HtmlProjectSchema.index({ creator: 1, createdAt: -1 });
HtmlProjectSchema.index({ isPublished: 1, publishedAt: -1 });

module.exports = mongoose.model('HtmlProject', HtmlProjectSchema);

