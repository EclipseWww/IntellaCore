/** Markdown 编辑器高度随内容变化：每 48 个字约一行，介于 min 和 max 之间（像素） */
const editorHeight = (text, min = 200, max = 600) => {
  const lines = String(text || '').split('\n')
    .reduce((count, line) => count + Math.max(1, Math.ceil(line.length / 48)), 0);
  return Math.min(max, Math.max(min, lines * 24 + 96));
};

export default editorHeight;
