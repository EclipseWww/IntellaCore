const User = require('../models/User');
const Class = require('../models/Class');

/**
 * HTML 作品的发布范围：
 * class 本班可见、grade 本年级可见、all 所有人可见。
 * “班级”指作者的行政班，“年级”指行政班的入学年份；都按发布时记录，之后换班不影响已发布的作品。
 * 教师和管理员能看到全部作品；旧作品没有发布范围，按所有人可见处理。
 */
const SCOPES = ['class', 'grade', 'all'];
const SCOPE_LABEL = { class: '本班可见', grade: '本年级可见', all: '所有人可见' };

const isStaff = user => !!user && (user.role === 'teacher' || user.role === 'admin');
const badRequest = message => Object.assign(new Error(message), { status: 400 });

/** 学生的行政班和年级；没有行政班时返回 null */
async function adminClassOf(userId) {
    if (!userId) return null;
    const user = await User.findById(userId).select('classId');
    if (!user || !user.classId) return null;
    const cls = await Class.findById(user.classId).select('grade type');
    if (!cls || cls.type === 'elective') return null;
    return { classId: cls._id, grade: cls.grade == null ? null : cls.grade };
}

/** 发布时写入作品的字段；所选范围不可用（如没有班级）时抛出 400 */
async function publishFields(creatorId, scope) {
    if (!SCOPES.includes(scope)) throw badRequest('发布范围不正确');
    const info = await adminClassOf(creatorId);
    if (scope === 'class' && !info) throw badRequest('作者还没有分到班级，只能选择“所有人可见”');
    if (scope === 'grade' && (!info || info.grade == null)) throw badRequest('作者还没有分到年级，只能选择“所有人可见”');
    return {
        publishScope: scope,
        publishClass: info ? info.classId : null,
        publishGrade: info ? info.grade : null
    };
}

/** 查看者能看到哪些已发布作品（MongoDB 查询条件，和 isPublished: true 一起用） */
async function visibilityFilter(user) {
    const everyone = { publishScope: { $in: [null, 'all'] } };
    if (!user) return everyone;
    if (isStaff(user)) return {};
    const userId = user.id || user._id;
    const or = [everyone, { creator: userId }];
    const info = await adminClassOf(userId);
    if (info) {
        or.push({ publishScope: 'class', publishClass: info.classId });
        if (info.grade != null) or.push({ publishScope: 'grade', publishGrade: info.grade });
    }
    return { $or: or };
}

module.exports = { SCOPES, SCOPE_LABEL, adminClassOf, publishFields, visibilityFilter };
