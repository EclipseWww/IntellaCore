// 预览页面：在学生代码的 <head> 中插入 <base> 和链接处理脚本，保留学生写在 <head> 里的 <style>、<script>
const PREVIEW_INJECT = `<base href="${window.location.origin}/" />
<script>
document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a');
    // 新窗口打开的链接交给父窗口打开（预览在沙箱中，无法直接打开新窗口）
    if (link && link.target === '_blank') {
        e.preventDefault();
        window.parent.postMessage({ type: 'OPEN_LINK', url: link.href }, '*');
    }
});
</script>`;

export function buildPreviewDoc(code = '') {
    if (/<head(\s[^>]*)?>/i.test(code)) return code.replace(/<head(\s[^>]*)?>/i, match => `${match}\n${PREVIEW_INJECT}`);
    if (/<html(\s[^>]*)?>/i.test(code)) return code.replace(/<html(\s[^>]*)?>/i, match => `${match}<head>${PREVIEW_INJECT}</head>`);
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">${PREVIEW_INJECT}</head><body>${code}</body></html>`;
}
