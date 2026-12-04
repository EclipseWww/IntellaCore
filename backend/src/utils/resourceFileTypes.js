// 教师可上传的学习资源类型：管理员在“系统管理”中设置（设置项 resource.allowedExtensions），未设置时用默认列表
const SETTING_KEY = 'resource.allowedExtensions';

const DEFAULT_RESOURCE_EXTENSIONS = [
  '.doc', '.docx', '.pdf', '.ppt', '.pptx', '.xls', '.xlsx', '.txt',
  '.html', '.htm', '.py', '.c', '.cpp', '.zip', '.rar',
  '.jpg', '.jpeg', '.png', '.gif', '.mp4', '.avi', '.mp3', '.wav'
];

// 学生双击就会运行的程序和脚本：管理员也不能放开，避免学生机（Win7）被带毒文件感染
const BLOCKED_RESOURCE_EXTENSIONS = [
  '.exe', '.com', '.bat', '.cmd', '.msi', '.msp', '.scr', '.pif', '.cpl', '.dll', '.sys',
  '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.hta', '.ps1', '.psm1', '.reg', '.lnk', '.inf',
  '.jar', '.sh', '.app', '.dmg', '.pkg', '.apk'
];

const MAX_EXTENSIONS = 100;
const EXT_PATTERN = /^\.[a-z0-9]{1,10}$/;

/**
 * 校验并整理管理员填写的类型：统一小写、补上开头的点、去重。
 * 返回 { extensions } 或 { error }（给管理员看的中文说明）。
 */
function normalizeExtensions(value) {
  if (!Array.isArray(value)) return { error: '文件类型必须是列表' };
  const extensions = [];
  for (const item of value) {
    if (typeof item !== 'string') return { error: '文件类型必须是文字' };
    let ext = item.trim().toLowerCase();
    if (!ext) continue;
    if (!ext.startsWith('.')) ext = `.${ext}`;
    if (!EXT_PATTERN.test(ext)) return { error: `“${item}”不是有效的扩展名，只能包含字母和数字，例如 .pdf` };
    if (BLOCKED_RESOURCE_EXTENSIONS.includes(ext)) return { error: `${ext} 是可执行程序或脚本，为了学生电脑的安全不允许上传` };
    if (!extensions.includes(ext)) extensions.push(ext);
  }
  if (!extensions.length) return { error: '至少保留一种文件类型' };
  if (extensions.length > MAX_EXTENSIONS) return { error: `最多设置 ${MAX_EXTENSIONS} 种文件类型` };
  return { extensions };
}

// 每次上传都要读，缓存一会儿；本进程中管理员保存后立即清除
const CACHE_MS = 60 * 1000;
let cache = null;

async function getAllowedResourceExtensions() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.extensions;
  const Setting = require('../models/Setting');
  const setting = await Setting.findOne({ key: SETTING_KEY }).lean();
  // 数据库里的值也再过一遍校验，防止旧数据或手改的数据放开被禁止的类型
  const { extensions } = setting ? normalizeExtensions(setting.value) : {};
  cache = { at: Date.now(), extensions: extensions || DEFAULT_RESOURCE_EXTENSIONS };
  return cache.extensions;
}

function clearResourceExtensionsCache() {
  cache = null;
}

module.exports = {
  SETTING_KEY,
  DEFAULT_RESOURCE_EXTENSIONS,
  BLOCKED_RESOURCE_EXTENSIONS,
  normalizeExtensions,
  getAllowedResourceExtensions,
  clearResourceExtensionsCache
};
