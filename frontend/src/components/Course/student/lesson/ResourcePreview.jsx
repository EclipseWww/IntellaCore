import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Image, Modal, Space, Spin, message } from 'antd';
import { ExportOutlined, FullscreenExitOutlined, FullscreenOutlined, DownloadOutlined } from '@ant-design/icons';
import api, { API_BASE_URL } from '../../../../services/api';
import { HTML_PREVIEW_SANDBOX, decodeHtmlBytes, showHtmlInWindow } from '../../../../utils/htmlResource';
import { resourceDownloadPath, resourceKind, resourceName } from './lessonHelpers';

// 作业文件（学生自己提交的）和学习资源用不同的下载接口
const downloadPath = (resource, assignment) => (assignment
  ? `/download/assignment/${String(resource.path || '').replace('uploads/assignments/', '')}`
  : resourceDownloadPath(resource));

const fetchResourceBlob = async (resource, onProgress, assignment = false) => {
  const response = await api.get(downloadPath(resource, assignment), {
    responseType: 'blob',
    onDownloadProgress: onProgress
  });
  return response.data;
};

// 视频需要边下边播，只能用地址加 token 的方式（与原来一致）
const videoUrl = (path) => `${API_BASE_URL}/api/download/resource/${path}?token=${localStorage.getItem('token')}&inline=1`;

/** Markdown 中的视频链接转成可以播放的地址 */
export function markdownVideoUrl(href) {
  if (!href) return '';
  const token = localStorage.getItem('token');
  if (href.startsWith('/resources/') || href.startsWith('resources/')) return videoUrl(href.replace(/^\/?resources\//, ''));
  if (href.startsWith('/public/media/')) return `${API_BASE_URL}${href}`;
  if (href.startsWith('/api/download/resource/')) {
    const base = `${API_BASE_URL}${href}`;
    return /([?&])token=/.test(base) ? base : `${base}${base.includes('?') ? '&' : '?'}token=${token}&inline=1`;
  }
  if (!/^https?:\/\//i.test(href) && /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(href)) return videoUrl(href.replace(/^\/+/, ''));
  return href;
}

/** 下载资源：交给浏览器保存，下载过程中显示进度，同一个资源不会重复下载 */
export function useResourceDownload() {
  const [downloading, setDownloading] = useState({});
  const busy = useRef(new Set());

  const download = useCallback(async (resource, { assignment = false } = {}) => {
    if (!resource?.path) {
      message.error('资源路径无效');
      return;
    }
    const id = resource.path;
    if (busy.current.has(id)) {
      message.info('正在下载，请稍候');
      return;
    }
    busy.current.add(id);
    setDownloading(prev => ({ ...prev, [id]: true }));
    const key = `download-${id}`;
    const name = resource.originalName || resourceName(resource) || '下载文件';
    message.loading({ content: `正在下载 ${name}…`, key, duration: 0 });
    try {
      const blob = await fetchResourceBlob(resource, (event) => {
        if (event.total) {
          message.loading({ content: `正在下载 ${name}… ${Math.round((event.loaded / event.total) * 100)}%`, key, duration: 0 });
        }
      }, assignment);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // 立即释放地址在部分浏览器上会让下载失败，稍后再释放
      setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
      message.success({ content: `${name} 已下载`, key, duration: 2 });
    } catch (error) {
      message.error({ content: '下载失败，请稍后重试', key });
    } finally {
      busy.current.delete(id);
      setDownloading(prev => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  }, []);

  return { download, downloading };
}

/** Word 文件预览（复用教师批阅时用的 docx-preview） */
const DocxView = ({ blob }) => {
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (!blob || !ref.current) return undefined;
    ref.current.innerHTML = '';
    import('docx-preview')
      .then(({ renderAsync }) => renderAsync(blob, ref.current, ref.current, { className: 'docx', inWrapper: true, breakPages: true }))
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [blob]);
  if (failed) return <div className="resource-preview-failed">这个 Word 文件无法预览，请下载后用 Word 打开。</div>;
  return <div ref={ref} className="resource-preview-docx" />;
};

/**
 * 学习资源预览：图片、视频、网页、PDF、Word 在页面里打开，其余类型下载。
 * 返回 openResource（点资源卡片）、openVideo（Markdown 里的视频链接）和需要渲染的弹窗。
 */
export function useResourcePreview({ download }) {
  const [preview, setPreview] = useState(null); // { kind, title, resource, html, url, blob }
  const [fullscreen, setFullscreen] = useState(false);
  const objectUrl = useRef(null);

  const releaseObjectUrl = () => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  };

  const close = useCallback(() => {
    setPreview(null);
    setFullscreen(false);
    releaseObjectUrl();
  }, []);

  useEffect(() => releaseObjectUrl, []);

  const openResource = useCallback(async (resource) => {
    const kind = resourceKind(resource);
    if (kind === 'other') {
      download(resource);
      return;
    }
    if (!resource.path) {
      message.error('资源路径无效');
      return;
    }
    const title = resourceName(resource) || '学习资源';
    if (kind === 'video') {
      setPreview({ kind, title, resource, url: videoUrl(String(resource.path).replace(/^\/?resources\//, '')) });
      return;
    }
    const key = 'resource-preview';
    message.loading({ content: '正在打开…', key, duration: 0 });
    try {
      const blob = await fetchResourceBlob(resource);
      releaseObjectUrl();
      if (kind === 'html') {
        setPreview({ kind, title, resource, html: decodeHtmlBytes(await blob.arrayBuffer()) });
      } else if (kind === 'docx') {
        setPreview({ kind, title, resource, blob });
      } else {
        const typed = kind === 'pdf' && blob.type !== 'application/pdf' ? new Blob([blob], { type: 'application/pdf' }) : blob;
        objectUrl.current = URL.createObjectURL(typed);
        setPreview({ kind, title, resource, url: objectUrl.current });
      }
      message.destroy(key);
    } catch (error) {
      message.error({ content: '打开失败，可以点“下载”保存到电脑后查看', key });
    }
  }, [download]);

  const openVideo = useCallback((href, title) => {
    const url = markdownVideoUrl(href);
    if (url) setPreview({ kind: 'video', title: title || '视频', url });
  }, []);

  const openHtmlInNewWindow = () => {
    if (!showHtmlInWindow(window.open('', '_blank'), preview?.html, preview?.title)) {
      message.error('新窗口被浏览器拦截了，请允许本站弹出窗口');
    }
  };

  let element = null;
  if (preview?.kind === 'image') {
    element = (
      <Image
        style={{ display: 'none' }}
        src={preview.url}
        alt={preview.title}
        preview={{ visible: true, src: preview.url, onVisibleChange: visible => { if (!visible) close(); } }}
      />
    );
  } else if (preview) {
    const fill = preview.kind !== 'docx';
    element = (
      <Modal
        open
        title={(
          <Space size="middle" wrap>
            <span>{preview.title}</span>
            <Button type="text" size="small" icon={fullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />} onClick={() => setFullscreen(!fullscreen)}>
              {fullscreen ? '退出全屏' : '全屏查看'}
            </Button>
            {preview.kind === 'html' && (
              <Button type="text" size="small" icon={<ExportOutlined />} onClick={openHtmlInNewWindow}>在新窗口打开</Button>
            )}
            {preview.resource && (
              <Button type="text" size="small" icon={<DownloadOutlined />} onClick={() => download(preview.resource)}>下载</Button>
            )}
          </Space>
        )}
        onCancel={close}
        footer={null}
        width={fullscreen ? '100%' : '80%'}
        style={{ top: fullscreen ? 0 : 60, maxWidth: fullscreen ? '100vw' : 1200, paddingBottom: 0 }}
        className={fullscreen ? 'fullscreen-modal' : ''}
        // 网页里可能正在操作，点遮罩或按 Esc 不关闭
        maskClosable={preview.kind !== 'html'}
        keyboard={preview.kind !== 'html'}
        styles={{ body: { padding: 0, height: fullscreen ? 'calc(100vh - 55px)' : '80vh', overflow: fill ? 'hidden' : 'auto' } }}
        destroyOnClose
      >
        {preview.kind === 'html' && (
          <iframe srcDoc={preview.html} title="网页预览" sandbox={HTML_PREVIEW_SANDBOX} className="resource-preview-frame" />
        )}
        {preview.kind === 'pdf' && <iframe src={preview.url} title="PDF 预览" className="resource-preview-frame" />}
        {preview.kind === 'video' && (
          <video src={preview.url} className="resource-preview-video" controls controlsList="nodownload" preload="metadata" autoPlay />
        )}
        {preview.kind === 'docx' && (preview.blob ? <DocxView blob={preview.blob} /> : <Spin />)}
      </Modal>
    );
  }

  return { openResource, openVideo, previewElement: element };
}
