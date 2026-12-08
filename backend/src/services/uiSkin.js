const mongoose = require('mongoose');
const User = require('../models/User');
const Class = require('../models/Class');
const { contextClassId } = require('./classRoster');

/**
 * 界面皮肤：教师（和管理员）各自在界面上选择，保存在自己的账号上（User.uiSkin）。
 * 学生使用本次登录所在班级的负责教师（Class.teacher）的皮肤：
 * 行政班看班主任/任课教师，社团课等教学班看负责教师，共同执教的教师不影响。
 */
const SKINS = ['default', 'liquid-glass'];
const normalize = value => (SKINS.includes(value) ? value : 'default');

async function skinForClass(classId) {
  if (!classId || !mongoose.isValidObjectId(String(classId))) return 'default';
  const cls = await Class.findById(classId).select('teacher').populate('teacher', 'uiSkin').lean();
  return normalize(cls?.teacher?.uiSkin);
}

async function skinForUser(userId) {
  const user = await User.findById(userId).select('role uiSkin classId sessionClassId').lean();
  if (!user) return 'default';
  if (user.role === 'student') return skinForClass(contextClassId(user));
  return normalize(user.uiSkin);
}

module.exports = { SKINS, normalize, skinForClass, skinForUser };
