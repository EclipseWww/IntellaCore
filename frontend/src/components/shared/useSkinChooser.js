import { useEffect, useRef, useState } from 'react';
import { message } from 'antd';
import { paletteIsFree, previewPalette, saveMySkin, savePalette, useSkinState } from '../../theme/skin';
import { PALETTES, findPalette } from '../../theme/palette';
import { isHex } from '../../theme/color';

// 和外观自带配色一样的预设不再单独列出（液态玻璃的“默认”就是青竹），免得花积分买到同样的颜色
export const sameAsDefault = (p, def) => !!p.primary && p.primary === def.defaultPalette?.primary;
export const paletteLabel = value => (isHex(value) ? '自定义' : findPalette(value)?.label || '默认');
const errorText = e => e?.response?.data?.message || '保存失败，请稍后再试';

/**
 * 选外观、选配色（顶栏弹出框 SkinPicker 和学生的“界面外观”页共用）。
 * 外观免费，选完立即保存。学生换到没买过的配色要花积分：先预览（pending），confirm() 才扣积分并保存，
 * cancel() 恢复原来的配色；默认配色和买过的配色免费，选了直接保存。教师、管理员都免费。
 * 组件卸载时如果还在预览，自动恢复原来的配色。
 */
export default function useSkinChooser() {
  const s = useSkinState();
  const { skin, def, paletteValue, owned } = s;
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(null); // 正在预览、还没付积分的配色
  const pendingRef = useRef(null);

  const setPendingValue = (value) => {
    pendingRef.current = value;
    setPending(value);
  };
  const cancel = () => {
    if (pendingRef.current) previewPalette(null);
    setPendingValue(null);
  };

  useEffect(() => () => { if (pendingRef.current) previewPalette(null); }, []);

  const run = async (task) => {
    if (saving) return;
    setSaving(true);
    try {
      await task();
    } catch (e) {
      message.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const chooseSkin = (value) => {
    if (value === skin) return;
    cancel();
    run(() => saveMySkin(value));
  };

  const choosePalette = (value) => {
    if (value === paletteValue && !pendingRef.current) return;
    if (paletteIsFree(s, value)) {
      setPendingValue(null);
      run(() => savePalette(value));
      return;
    }
    setPendingValue(value);
    previewPalette(value);
  };

  // 失败（如积分不足）时页面已恢复原来的配色，确认栏也一起收起
  const confirm = () => run(async () => {
    try {
      await savePalette(pendingRef.current);
    } finally {
      setPendingValue(null);
    }
  });

  // 拖动取色器时只预览；松开后按 choosePalette 处理（免费直接保存，要花积分的进入确认）
  const previewCustom = hex => previewPalette(hex);
  const closeCustom = () => { if (!pendingRef.current) previewPalette(null); };

  const customs = [...new Set([...owned.filter(isHex), ...(isHex(paletteValue) ? [paletteValue] : [])])];
  const shown = pending || paletteValue;
  const custom = isHex(pending) && !customs.includes(pending) ? pending : null;
  const presets = PALETTES.filter(p => !sameAsDefault(p, def));

  return {
    s, saving, pending, shown, custom, customs, presets,
    chooseSkin, choosePalette, confirm, cancel, previewCustom, closeCustom,
    isFree: value => paletteIsFree(s, value),
  };
}
