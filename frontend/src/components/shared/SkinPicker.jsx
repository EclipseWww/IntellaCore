import React, { useRef, useState } from 'react';
import { Button, ColorPicker, Popover, message } from 'antd';
import { BgColorsOutlined, CheckOutlined } from '@ant-design/icons';
import { SKINS, paletteIsFree, previewPalette, saveMySkin, savePalette, useSkinState } from '../../theme/skin';
import { PALETTES, findPalette, swatchColors } from '../../theme/palette';
import { isHex } from '../../theme/color';
import './SkinPicker.css';

const swatchStyle = ({ primary, secondary }) => ({
  background: `linear-gradient(135deg, ${primary} 50%, ${secondary || primary} 50%)`,
});
// 和外观自带配色一样的预设不再单独列出（液态玻璃的“默认”就是青竹），免得花积分买到同样的颜色
const sameAsDefault = (p, def) => !!p.primary && p.primary === def.defaultPalette?.primary;
const paletteLabel = value => (isHex(value) ? '自定义' : findPalette(value)?.label || '默认');
const errorText = e => e?.response?.data?.message || '保存失败，请稍后再试';

/**
 * 顶栏的“界面皮肤”按钮：上面选外观，下面选配色（对所有外观都生效）。
 * 外观免费，选完立即保存；配色可选预设或自定义主色（拖动时实时预览）。
 * 学生换到没买过的配色要花积分：先预览，点“确认”才扣积分并保存，取消或关掉弹出框恢复原来的配色；
 * 默认配色和买过的配色免费，点了直接保存。教师、管理员都免费。
 * 外观设置了 fixedPalette（如像素）时不显示配色。
 * variant：teacher 教师顶栏（极简皮肤下的文字按钮，液态玻璃下的圆形按钮）；student 学生顶栏的圆形按钮。
 */
const SkinPicker = ({ variant = 'teacher', glass = false }) => {
  const s = useSkinState();
  const { skin, def, paletteValue, owned, price } = s;
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(null); // 学生正在预览、还没付积分的配色
  const pendingRef = useRef(null);

  const setPendingValue = (value) => {
    pendingRef.current = value;
    setPending(value);
  };
  const cancelPending = () => {
    if (pendingRef.current) previewPalette(null);
    setPendingValue(null);
  };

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

  const chooseSkin = value => value !== skin && run(() => saveMySkin(value));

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

  // 色块：所有预设，加上买过的自定义颜色
  const customs = [...new Set([...owned.filter(isHex), ...(isHex(paletteValue) ? [paletteValue] : [])])];
  const shown = pending || paletteValue;
  const custom = isHex(pending) && !customs.includes(pending) ? pending : null;

  const swatch = (value, label, colors) => {
    const active = value === shown;
    const free = paletteIsFree(s, value);
    return (
      <button
        type="button"
        key={value}
        role="radio"
        aria-checked={active}
        aria-label={label}
        title={free ? label : `${label} · ${price} 积分`}
        className={`skin-palette${active ? ' active' : ''}`}
        style={swatchStyle(colors)}
        disabled={saving}
        onClick={() => choosePalette(value)}
      />
    );
  };

  const content = (
    <div className="skin-picker">
      <div className="skin-picker-caption">外观</div>
      {SKINS.map(item => {
        const active = item.value === skin;
        return (
          <button
            type="button"
            key={item.value}
            className={`skin-option${active ? ' active' : ''}`}
            aria-pressed={active}
            disabled={saving}
            onClick={() => chooseSkin(item.value)}
          >
            <span className={`skin-swatch skin-swatch-${item.value}`} aria-hidden="true"><i /><i /></span>
            <span className="skin-option-label">{item.label}</span>
            {active && <CheckOutlined className="skin-option-check" />}
          </button>
        );
      })}
      {!def.fixedPalette && <>
      <div className="skin-picker-caption">配色</div>
      <div className="skin-palettes" role="radiogroup" aria-label="配色">
        {PALETTES.filter(p => !sameAsDefault(p, def)).map(p => swatch(p.value, p.label, swatchColors(p.value, def)))}
        {customs.map(hex => swatch(hex, '自定义', swatchColors(hex, def)))}
      </div>
      <ColorPicker
        value={custom || (isHex(shown) ? shown : swatchColors(shown, def).primary)}
        disabledAlpha
        placement="leftBottom"
        format="hex"
        onChange={c => previewPalette(c.toHexString())}
        onChangeComplete={c => choosePalette(c.toHexString().toLowerCase())}
        onOpenChange={(isOpen) => { if (!isOpen && !pendingRef.current) previewPalette(null); }}
      >
        <button
          type="button"
          title={price ? `自定义颜色 · ${price} 积分` : '自定义颜色'}
          className={`skin-custom${custom ? ' active' : ''}`}
          disabled={saving}
        >
          <i className="skin-custom-dot" style={custom ? { background: custom } : undefined} aria-hidden="true" />
          自定义颜色
        </button>
      </ColorPicker>
      {pending && (
        <div className="skin-confirm">
          <span className="skin-confirm-label">{paletteLabel(pending)}</span>
          <Button size="small" onClick={cancelPending} disabled={saving}>取消</Button>
          <Button size="small" type="primary" onClick={confirm} loading={saving}>{`${price} 积分`}</Button>
        </div>
      )}
      </>}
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
    <Popover
      trigger="click"
      placement="bottomRight"
      title="界面皮肤"
      content={content}
      open={open}
      onOpenChange={(next) => { setOpen(next); if (!next) cancelPending(); }}
    >
      {trigger}
    </Popover>
  );
};

export default SkinPicker;
