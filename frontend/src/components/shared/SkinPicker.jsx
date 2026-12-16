import React, { useState } from 'react';
import { Button, ColorPicker, Popover, message } from 'antd';
import { BgColorsOutlined, CheckOutlined } from '@ant-design/icons';
import { SKINS, previewPalette, saveMySkin, useSkinState } from '../../theme/skin';
import { findPalette } from '../../theme/palette';
import { isHex } from '../../theme/color';
import './SkinPicker.css';

/** 配色色块：左上主色、右下辅助色；原色显示一种颜色 */
const swatchStyle = (p) => ({
  background: p.primary ? `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary || p.primary} 50%)` : p.swatch,
});

/**
 * 顶栏的“界面皮肤”按钮：每个人选择自己的皮肤（外观）和这个皮肤的配色，选择后立即保存并切换。
 * 配色可选预设，也可自定义主色（拖动时实时预览，松开后保存）。
 * variant：teacher 教师顶栏（极简皮肤下的文字按钮，液态玻璃下的圆形按钮）；student 学生顶栏的圆形按钮。
 */
const SkinPicker = ({ variant = 'teacher', glass = false }) => {
  const { skin, def, paletteValue } = useSkinState();
  const [saving, setSaving] = useState(false);

  const save = async (value, palette) => {
    if (saving) return;
    setSaving(true);
    try {
      await saveMySkin(value, palette);
    } catch (e) {
      message.error('保存失败，请稍后再试');
    } finally {
      setSaving(false);
    }
  };

  const custom = isHex(paletteValue) ? paletteValue : null;

  const content = (
    <div className="skin-picker">
      {SKINS.map(s => {
        const active = s.value === skin;
        return (
          <button
            type="button"
            key={s.value}
            className={`skin-option${active ? ' active' : ''}`}
            aria-pressed={active}
            disabled={saving}
            onClick={() => !active && save(s.value)}
          >
            <span className={`skin-swatch skin-swatch-${s.value}`} aria-hidden="true"><i /><i /></span>
            <span className="skin-option-label">{s.label}</span>
            {active && <CheckOutlined className="skin-option-check" />}
          </button>
        );
      })}
      <div className="skin-palettes" role="radiogroup" aria-label="配色">
        {def.palettes.map(findPalette).filter(Boolean).map(p => {
          const active = p.value === paletteValue;
          return (
            <button
              type="button"
              key={p.value}
              role="radio"
              aria-checked={active}
              aria-label={p.label}
              title={p.label}
              className={`skin-palette${active ? ' active' : ''}`}
              style={swatchStyle(p)}
              disabled={saving}
              onClick={() => !active && save(skin, p.value)}
            />
          );
        })}
        {def.customPalette && (
          <ColorPicker
            value={custom || def.palettes.map(findPalette).find(p => p?.primary)?.primary}
            disabledAlpha
            format="hex"
            onChange={c => previewPalette(c.toHexString())}
            onChangeComplete={c => save(skin, c.toHexString().toLowerCase())}
            onOpenChange={open => { if (!open) previewPalette(null); }}
          >
            <button
              type="button"
              role="radio"
              aria-checked={!!custom}
              aria-label="自定义"
              title="自定义"
              className={`skin-palette skin-palette-custom${custom ? ' active' : ''}`}
              style={custom ? { background: custom } : undefined}
              disabled={saving}
            />
          </ColorPicker>
        )}
      </div>
    </div>
  );

  let trigger;
  if (variant === 'student') {
    trigger = <button type="button" className="student-skin-button" aria-label="界面皮肤" title="界面皮肤"><BgColorsOutlined /></button>;
  } else if (glass) {
    trigger = <button type="button" className="lg-skin-button" aria-label="界面皮肤" title="界面皮肤"><BgColorsOutlined /></button>;
  } else {
    trigger = <Button type="link" icon={<BgColorsOutlined />} className="teacher-skin-button">界面皮肤</Button>;
  }

  return (
    <Popover trigger="click" placement="bottomRight" title="界面皮肤" content={content}>
      {trigger}
    </Popover>
  );
};

export default SkinPicker;
