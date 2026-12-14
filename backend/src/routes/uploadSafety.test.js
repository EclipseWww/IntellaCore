const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const { uploadErrorResponse } = require('../middleware/uploadErrors');

// multer 的回归测试：畸形上传请求不能让进程抛未捕获异常或让请求挂起，中文文件名解码方式不能变
const BOUNDARY = '----uploadSafetyBoundary';
const LIMITS = { fileSize: 1024, files: 1 };
const TIMEOUT_MS = 3000;

function buildApp(tmpDir) {
  const app = express();
  const uploads = {
    memory: multer({ storage: multer.memoryStorage(), limits: LIMITS }),
    disk: multer({ dest: tmpDir, limits: LIMITS })
  };
  for (const [name, upload] of Object.entries(uploads)) {
    app.post(`/${name}`, upload.single('file'), (req, res) => {
      res.json({ originalname: req.file?.originalname ?? null });
    });
  }
  app.use((err, req, res, next) => {
    const upload = uploadErrorResponse(err);
    res.status(upload?.status || err.status || 400).json({ code: err.code, message: upload?.message || err.message });
  });
  return app;
}

// 自己拼 multipart 正文，才能造出 FormData 造不出的畸形数据
function part(disposition, content) {
  return Buffer.concat([
    Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: ${disposition}\r\nContent-Type: application/octet-stream\r\n\r\n`, 'utf8'),
    Buffer.from(content),
    Buffer.from('\r\n')
  ]);
}

const closing = Buffer.from(`--${BOUNDARY}--\r\n`);

function send(port, route, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: route,
      method: 'POST',
      agent: false,
      headers: {
        'Content-Type': `multipart/form-data; boundary=${BOUNDARY}`,
        'Content-Length': body.length
      }
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        clearTimeout(timer);
        resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
      });
    });
    const timer = setTimeout(() => req.destroy(new Error(`${route} ${TIMEOUT_MS}ms 内没有响应`)), TIMEOUT_MS);
    req.on('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    req.end(body);
  });
}

const cases = {
  '字段名为空': {
    body: Buffer.concat([part('form-data; name=""; filename="a.txt"', 'x'), closing]),
    status: 400,
    message: '上传失败，请重试'
  },
  '文件段没有字段名': {
    body: Buffer.concat([part('form-data; filename="a.txt"', 'x'), closing])
  },
  '缺少结束 boundary': {
    body: part('form-data; name="file"; filename="a.txt"', 'x'),
    status: 400,
    message: '上传数据不完整，请重新上传'
  },
  '文件超过大小限制': {
    body: Buffer.concat([part('form-data; name="file"; filename="a.txt"', 'x'.repeat(2048)), closing]),
    status: 413,
    message: '文件太大'
  }
};

test('上传组件：畸形请求与中文文件名', async t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-safety-'));
  const uncaught = [];
  const onUncaught = error => uncaught.push(error);
  process.on('uncaughtException', onUncaught);

  const server = buildApp(tmpDir).listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();

  t.after(() => {
    process.removeListener('uncaughtException', onUncaught);
    server.closeAllConnections();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  for (const route of ['/memory', '/disk']) {
    for (const [name, { body, status, message }] of Object.entries(cases)) {
      await t.test(`${route} ${name}`, async sub => {
        const res = await send(port, route, body);
        sub.diagnostic(`status=${res.status} code=${res.body.code} message=${res.body.message}`);
        if (status) {
          assert.equal(res.status, status);
          assert.equal(res.body.message, message);
        }
      });
    }

    // 浏览器和 curl 都直接发 UTF-8 原始字节，业务代码按 latin1 转回
    await t.test(`${route} 中文文件名`, async () => {
      const body = Buffer.concat([part('form-data; name="file"; filename="作业一.xlsx"', 'x'), closing]);
      const res = await send(port, route, body);
      assert.equal(res.status, 200);
      assert.equal(Buffer.from(res.body.originalname, 'latin1').toString('utf8'), '作业一.xlsx');
    });
  }

  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(uncaught.map(error => error.message), []);
});
