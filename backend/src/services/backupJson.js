// 备份数据文件的流式读写。
// 以前整张表一次性 JSON.stringify / JSON.parse，表大到几百 MB 时会超过 V8 字符串上限
// （RangeError: Invalid string length），该表被跳过，备份里就少了这张表。
// 现在按“每行一条记录”的 JSON 数组写出：
//   [
//   {...},
//   {...}
//   ]
// 文件仍是合法的 JSON 数组，旧版本能直接读取（表不大时）；读取时逐行解析，不受文件大小限制。
// 旧版本导出的缩进格式文件按整份 JSON.parse 读取（能写出来的旧文件都在字符串上限以内）。
const fs = require('fs');
const readline = require('readline');
const { Readable } = require('stream');

// 把 Mongoose 查询游标转成 JSON 数组文本流；onDone(count) 在写完时调用
function collectionJsonStream(cursor, onDone) {
  let count = 0;
  async function* gen() {
    yield '[\n';
    for await (const doc of cursor) {
      yield (count === 0 ? '' : ',\n') + JSON.stringify(doc);
      count++;
    }
    yield (count === 0 ? '' : '\n') + ']\n';
    if (onDone) onDone(count);
  }
  return Readable.from(gen(), { objectMode: false });
}

// 把一张表追加到 archiver 归档，等这张表写完再返回条数（写出失败时抛错，不再静默跳过）
function appendCollection(archive, model, fileName) {
  return new Promise((resolve, reject) => {
    const cursor = model.find({}).lean().cursor({ batchSize: 500 });
    let done = false;
    const stream = collectionJsonStream(cursor, (count) => { done = true; resolve(count); });
    stream.on('error', (err) => { if (!done) reject(err); });
    archive.append(stream, { name: fileName });
  });
}

function parseLine(line) {
  let s = line.trim();
  if (s.endsWith(',')) s = s.slice(0, -1);
  return JSON.parse(s);
}

// 判断文件是否为“每行一条”的格式：第一行是 "["，第二行是一条完整记录或 "]"
async function isLineFormat(filePath) {
  const rl = readline.createInterface({ input: fs.createReadStream(filePath, { encoding: 'utf8' }), crlfDelay: Infinity });
  const lines = [];
  try {
    for await (const line of rl) {
      lines.push(line);
      if (lines.length >= 2) break;
    }
  } finally {
    rl.close();
  }
  if (lines.length < 2 || lines[0].trim() !== '[') return false;
  const second = lines[1].trim();
  if (second === ']') return true;
  try {
    const v = parseLine(second);
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  } catch (e) {
    return false;
  }
}

// 逐批读取备份数据文件；onBatch(items) 可为 async。返回总条数。格式不对时抛错。
async function readCollection(filePath, onBatch, { batchSize = 500 } = {}) {
  let count = 0;
  let batch = [];
  const flush = async () => {
    if (batch.length === 0) return;
    const items = batch;
    batch = [];
    if (onBatch) await onBatch(items);
  };

  if (await isLineFormat(filePath)) {
    const rl = readline.createInterface({ input: fs.createReadStream(filePath, { encoding: 'utf8' }), crlfDelay: Infinity });
    let lineNo = 0;
    let closed = false;
    for await (const line of rl) {
      lineNo++;
      const s = line.trim();
      if (lineNo === 1 || s === '') continue;
      if (s === ']') { closed = true; continue; }
      if (closed) throw new Error(`第 ${lineNo} 行：数组结束后还有内容`);
      let item;
      try {
        item = parseLine(s);
      } catch (e) {
        throw new Error(`第 ${lineNo} 行无法解析：${e.message}`);
      }
      batch.push(item);
      count++;
      if (batch.length >= batchSize) await flush();
    }
    if (!closed) throw new Error('文件不完整（缺少结尾的 ]）');
    await flush();
    return count;
  }

  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(data)) throw new Error('格式不正确');
  for (let i = 0; i < data.length; i += batchSize) {
    batch = data.slice(i, i + batchSize);
    count += batch.length;
    await flush();
  }
  return count;
}

// 只数条数（同时校验整份文件能解析）
function countCollection(filePath) {
  return readCollection(filePath, null);
}

module.exports = { collectionJsonStream, appendCollection, readCollection, countCollection };
