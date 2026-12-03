import { assetBaseUrl } from '../../services/htmlProjectAPI';

// 预览页面：在学生代码的 <head> 中插入 <base> 和链接处理脚本，保留学生写在 <head> 里的 <style>、<script>。
// 有网页 ID 时 <base> 指向该网页的素材地址，网页里直接写素材名（如 <img src="cat.png">）就能显示。
const previewInject = baseHref => `<base href="${baseHref}" />
<script>
document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a');
    if (!link) return;
    var href = link.getAttribute('href') || '';
    // 页内跳转（#id）：有 <base> 时浏览器会离开当前页，改为直接滚动到目标位置
    if (href.charAt(0) === '#') {
        e.preventDefault();
        var id = decodeURIComponent(href.slice(1));
        var target = id ? (document.getElementById(id) || document.getElementsByName(id)[0]) : document.body;
        if (target && target.scrollIntoView) target.scrollIntoView();
        return;
    }
    // 新窗口打开的链接交给父窗口打开（预览在沙箱中，无法直接打开新窗口）
    if (link.target === '_blank') {
        e.preventDefault();
        window.parent.postMessage({ type: 'OPEN_LINK', url: link.href }, '*');
    }
});
</script>`;

/**
 * fallbackBase：没有网页 ID 时用的素材地址（课时活动里还没保存过时，指向老师提供的活动公共素材）
 * extraHead：额外放进 <head> 的内容（编辑器的“检查元素”脚本）
 */
export function buildPreviewDoc(code = '', projectId, fallbackBase, extraHead = '') {
    const inject = previewInject(projectId ? assetBaseUrl(projectId) : (fallbackBase || `${window.location.origin}/`)) + extraHead;
    if (/<head(\s[^>]*)?>/i.test(code)) return code.replace(/<head(\s[^>]*)?>/i, match => `${match}\n${inject}`);
    if (/<html(\s[^>]*)?>/i.test(code)) return code.replace(/<html(\s[^>]*)?>/i, match => `${match}<head>${inject}</head>`);
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">${inject}</head><body>${code}</body></html>`;
}
