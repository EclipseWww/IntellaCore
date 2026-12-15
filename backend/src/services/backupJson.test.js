const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { collectionJsonStream, readCollection, countCollection } = require('./backupJson');

async function streamToString(stream) {
  let s = '';
  for await (const chunk of stream) s += chunk;
  return s;
}

async function* cursorOf(docs) {
  for (const d of docs) yield d;
}

function tmpFile(content) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backupjson-'));
  const file = path.join(dir, 'data.json');
  fs.writeFileSync(file, content);
  return file;
}

test('collectionJsonStream writes a valid JSON array, one record per line', async () => {
  const docs = [{ _id: 'a', name: '张三', text: 'line1\nline2' }, { _id: 'b', n: 2 }];
  let counted = null;
  const text = await streamToString(collectionJsonStream(cursorOf(docs), (c) => { counted = c; }));
  assert.deepStrictEqual(JSON.parse(text), docs);
  assert.strictEqual(counted, 2);
  assert.strictEqual(text.split('\n')[0], '[');
  assert.strictEqual(text.split('\n').length, 5); // [, 2 records, ], trailing newline
});

test('collectionJsonStream handles an empty collection', async () => {
  let counted = null;
  const text = await streamToString(collectionJsonStream(cursorOf([]), (c) => { counted = c; }));
  assert.deepStrictEqual(JSON.parse(text), []);
  assert.strictEqual(counted, 0);
});

test('readCollection reads the line format in batches', async () => {
  const docs = Array.from({ length: 1205 }, (_, i) => ({ _id: String(i), v: i }));
  const file = tmpFile(await streamToString(collectionJsonStream(cursorOf(docs))));
  const batches = [];
  const total = await readCollection(file, (items) => { batches.push(items.length); }, { batchSize: 500 });
  assert.strictEqual(total, 1205);
  assert.deepStrictEqual(batches, [500, 500, 205]);
});

test('readCollection still reads old pretty-printed backups', async () => {
  const docs = [{ _id: 'a', nested: { x: [1, 2] } }, { _id: 'b' }];
  const got = [];
  const total = await readCollection(tmpFile(JSON.stringify(docs, null, 2)), (items) => { got.push(...items); });
  assert.strictEqual(total, 2);
  assert.deepStrictEqual(got, docs);
  assert.strictEqual(await countCollection(tmpFile('[]')), 0);
});

test('readCollection rejects truncated or malformed files', async () => {
  await assert.rejects(countCollection(tmpFile('[\n{"_id":"a"},\n{"_id":"b"}\n')), /不完整/);
  await assert.rejects(countCollection(tmpFile('[\n{"_id":"a"},\n{"_id":\n]\n')));
  await assert.rejects(countCollection(tmpFile('{"_id":"a"}')), /格式不正确/);
});
