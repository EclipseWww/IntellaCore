import { useEffect, useSyncExternalStore } from 'react';
import { previewCustomSkin } from '../../theme/skin';
import { normalizeCustomParams, templateParams } from '../../theme/customSkin';
import { serializeSkinCode } from '../../theme/customSkinCode';

/**
 * 正在设计的皮肤（编辑器是否打开、草稿参数、当前选项卡、代码和错误）放在组件外面。
 * 预览自己的皮肤时外观的布局能力会变（如液态玻璃的漂浮布局），页面会重新挂载编辑器所在的组件；
 * 状态放在这里，重新挂载后编辑器还在、改到一半的内容也还在。
 * 真正离开（切到别的页面）时没有编辑器再挂上来，结束设计并恢复原来的皮肤。
 */
let session = null; // { params, tab, code, errors }
let mounted = 0;
const listeners = new Set();
const emit = () => listeners.forEach(fn => fn());
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** 打开编辑器：已保存的皮肤，或者“清爽”模板 */
export const openCustomSkinEditor = (saved) => {
  const params = saved ? normalizeCustomParams(saved) : templateParams('fresh');
  session = { params, tab: 'params', code: serializeSkinCode(params), errors: [] };
  previewCustomSkin(params);
  emit();
};

export const updateCustomSkinSession = (patch) => {
  if (!session) return;
  session = { ...session, ...patch };
  if (patch.params) previewCustomSkin(session.params);
  emit();
};

/** 关闭编辑器；restore 为 true 时恢复原来的皮肤（取消），保存成功时页面已经换上新皮肤，不用恢复 */
export const closeCustomSkinEditor = (restore = true) => {
  if (!session) return;
  session = null;
  if (restore) previewCustomSkin(null);
  emit();
};

export const useCustomSkinSession = () => useSyncExternalStore(subscribe, () => session);

/** 编辑器组件里调用：卸载后如果没有重新挂载（真的离开了页面），结束设计 */
export const useCustomSkinEditorMount = () => {
  useEffect(() => {
    mounted += 1;
    return () => {
      mounted -= 1;
      setTimeout(() => { if (!mounted) closeCustomSkinEditor(); }, 0);
    };
  }, []);
};
