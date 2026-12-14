const multer = require('multer');

const reply = (status, message) => ({ status, message });
const TOO_LARGE = reply(413, '文件太大');
const WRONG_FILES = reply(400, '文件数量或字段不对');
const TOO_MUCH = reply(400, '上传内容过多');
const FAILED = reply(400, '上传失败，请重试');
const INCOMPLETE = reply(400, '上传数据不完整，请重新上传');

const MULTER_CODES = {
  LIMIT_FILE_SIZE: TOO_LARGE,
  LIMIT_FILE_COUNT: WRONG_FILES,
  LIMIT_UNEXPECTED_FILE: WRONG_FILES,
  LIMIT_PART_COUNT: TOO_MUCH,
  LIMIT_FIELD_KEY: TOO_MUCH,
  LIMIT_FIELD_VALUE: TOO_MUCH,
  LIMIT_FIELD_COUNT: TOO_MUCH
};

// busboy 解析失败和上传中断抛的是普通 Error（没有 code），只能按文案识别
const PARSE_ERRORS = new Set([
  'Unexpected end of form',
  'Unexpected end of file',
  'Malformed part header',
  'Malformed content type',
  'Multipart: Boundary not found',
  'Request aborted',
  'Request closed'
]);

// 上传错误返回 { status, message }，其他错误返回 null
function uploadErrorResponse(err) {
  if (err instanceof multer.MulterError) return { ...(MULTER_CODES[err.code] || FAILED) };
  if (PARSE_ERRORS.has(err?.message)) return { ...INCOMPLETE };
  return null;
}

module.exports = { uploadErrorResponse };
