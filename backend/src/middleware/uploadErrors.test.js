const test = require('node:test');
const assert = require('node:assert/strict');
const multer = require('multer');
const { uploadErrorResponse } = require('./uploadErrors');

test('multer 错误按 code 给出状态码和中文提示', () => {
  const cases = {
    LIMIT_FILE_SIZE: [413, '文件太大'],
    LIMIT_FILE_COUNT: [400, '文件数量或字段不对'],
    LIMIT_UNEXPECTED_FILE: [400, '文件数量或字段不对'],
    LIMIT_PART_COUNT: [400, '上传内容过多'],
    LIMIT_FIELD_KEY: [400, '上传内容过多'],
    LIMIT_FIELD_VALUE: [400, '上传内容过多'],
    LIMIT_FIELD_COUNT: [400, '上传内容过多'],
    MISSING_FIELD_NAME: [400, '上传失败，请重试'],
    INVALID_FIELD_NAME: [400, '上传失败，请重试']
  };
  for (const [code, [status, message]] of Object.entries(cases)) {
    assert.deepEqual(uploadErrorResponse(new multer.MulterError(code)), { status, message }, code);
  }
});

test('解析错误提示数据不完整', () => {
  for (const text of ['Unexpected end of form', 'Malformed part header', 'Multipart: Boundary not found']) {
    assert.deepEqual(uploadErrorResponse(new Error(text)), { status: 400, message: '上传数据不完整，请重新上传' }, text);
  }
});

test('非上传错误返回 null', () => {
  assert.equal(uploadErrorResponse(new Error('数据库连接失败')), null);
  assert.equal(uploadErrorResponse(Object.assign(new Error('x'), { code: 'LIMIT_FILE_SIZE' })), null);
  assert.equal(uploadErrorResponse(undefined), null);
});
