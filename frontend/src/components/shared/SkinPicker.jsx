import React, { useMemo, useState } from 'react';
import { Button, ColorPicker, Popover } from 'antd';
import { BgColorsOutlined, CheckOutlined, EditOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { SKINS } from '../../theme/skin';
import { buildPalette, swatchColors } from '../../theme/palette';
import { CUSTOM_SKIN, buildCustomSkin } from '../../theme/customSkin';
import { isHex } from '../../theme/color';
import useSkinChooser, { paletteLabel } from './useSkinChooser';
import CustomSkinEditor from './CustomSkinEditor';
import { openCustomSkinEditor, useCustomSkinSession } from './customSkinSession';
import './SkinPicker.css';

export const swatchStyle = ({ primary, secondary }) => ({
  background: `linear-gradient(135deg, ${primary} 50%, ${secondary || primary} 50%)`,
});

/** 外观的小预览图（各外观的样式在 SkinPicker.css 的 .skin-swatch-<value>） */
export const SkinSwatch = ({ value, className = '' }) => (
  <span className={`skin-swatch skin-swatch-${value} ${className}`} aria-hidden="true"><i /><i /></span>
);

/** 自己设计的皮肤的小预览图：用参数算出的 --cs-* 变量画；还没设计时 params 为空，显示一个加号 */
export const CustomSwatch = ({ params, className = '' }) => {
  const style = useMemo(() => {
    if (!params) return undefined;
    const def = buildCustomSkin(params);
    return def.vars(buildPalette(def.defaultPalette));
  }, [params]);
  if (!params) return <span className={`skin-swatch skin-swatch-new ${className}`} aria-hidden="true" />;
  return <span className={`skin-swatch skin-swatch-custom ${className}`} style={style} aria-hidden="true"><i /><i /></span>;
};

/** 取色器：拖动时预览，松开后按 choosePalette 处理 */
export const CustomColorButton = ({ chooser, placement = 'leftBottom', className = 'skin-custom' }) => {
  const { s, saving, shown, custom, previewCustom, closeCustom, choosePalette } = chooser;
  const price = s.price;
  return (
    <ColorPicker
      value={custom || (isHex(shown) ? shown : swatchColors(shown, s.def).primary)}
      disabledAlpha
      placement={placement}
      format="hex"
      onChange={c => previewCustom(c.toHexString())}
      onChangeComplete={c => choosePalette(c.toHexString().toLowerCase())}
      onOpenChange={(isOpen) => { if (!isOpen) closeCustom(); }}
    >
      <button
        type="button"
        title={price ? `自定义颜色 · ${price} 积分` : '自定义颜色'}
        className={`${className}${custom ? ' active' : ''}`}
        disabled={saving}
      >
        <i className="skin-custom-dot" style={custom ? { background: custom } : undefined} aria-hidden="true" />
        自定义颜色
      </button>
    </ColorPicker>
  );
};

/**
 * 教师、管理员顶栏的“界面皮肤”按钮：弹出框里上面选外观，下面选配色（对所有外观都生效）。
 * 学生顶栏的按钮直接打开“界面外观”页（pages/student/AppearanceSettings.jsx），那里可以看大预览、买配色。
 * 选择和扣积分的规则在 useSkinChooser。外观设置了 fixedPalette（如像素、水墨）时不显示配色。
 * variant：teacher 教师顶栏（极简皮肤下的文字按钮，液态玻璃下的圆形按钮）；student 学生顶栏的圆形按钮。
 */
const SkinPicker = ({ variant = 'teacher', glass = false }) => {
  if (variant === 'student') return <StudentSkinButton />;
  return <TeacherSkinPicker glass={glass} />;
};

const StudentSkinButton = () => {
  const navigate = useNavigate();
  return (
    <button type="button" className="student-skin-button" aria-label="界面外观" title="界面外观" onClick={() => navigate('/student?tab=appearance')}>
      <BgColorsOutlined />
    </button>
  );
};

const TeacherSkinPicker = ({ glass }) => {
  const chooser = useSkinChooser();
  const { s, saving, pending, shown, customs, presets, chooseSkin, choosePalette, confirm, cancel, isFree } = chooser;
  const { skin, def, price } = s;
  const [open, setOpen] = useState(false);
  const designing = !!useCustomSkinSession();

  const swatch = (value, label, colors) => {
    const active = value === shown;
    return (
      <button
        type="button"
        key={value}
        role="radio"
        aria-checked={active}
        aria-label={label}
        title={isFree(value) ? label : `${label} · ${price} 积分`}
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
            <SkinSwatch value={item.value} />
            <span className="skin-option-label">{item.label}</span>
            {active && <CheckOutlined className="skin-option-check" />}
          </button>
        );
      })}
      {s.custom && (
        <button
          type="button"
          className={`skin-option${skin === CUSTOM_SKIN ? ' active' : ''}`}
          aria-pressed={skin === CUSTOM_SKIN}
          disabled={saving}
          onClick={() => chooseSkin(CUSTOM_SKIN)}
        >
          <CustomSwatch params={s.custom} />
          <span className="skin-option-label">我的皮肤</span>
          {skin === CUSTOM_SKIN && <CheckOutlined className="skin-option-check" />}
        </button>
      )}
      <button type="button" className="skin-design" onClick={() => { cancel(); setOpen(false); openCustomSkinEditor(s.custom); }}>
        <EditOutlined />
        {s.custom ? '修改我的皮肤' : '设计我的皮肤'}
      </button>
      {!def.fixedPalette && <>
      <div className="skin-picker-caption">配色</div>
      <div className="skin-palettes" role="radiogroup" aria-label="配色">
        {presets.map(p => swatch(p.value, p.label, swatchColors(p.value, def)))}
        {customs.map(hex => swatch(hex, '自定义', swatchColors(hex, def)))}
      </div>
      <CustomColorButton chooser={chooser} />
      {pending && (
        <div className="skin-confirm">
          <span className="skin-confirm-label">{paletteLabel(pending)}</span>
          <Button size="small" onClick={cancel} disabled={saving}>取消</Button>
          <Button size="small" type="primary" onClick={confirm} loading={saving}>{`${price} 积分`}</Button>
        </div>
      )}
      </>}
    </div>
  );

  const trigger = glass
    ? <button type="button" className="lg-skin-button" aria-label="界面皮肤" title="界面皮肤"><BgColorsOutlined /></button>
    : <Button type="link" icon={<BgColorsOutlined />} className="teacher-skin-button">界面皮肤</Button>;

  return (
    <>
      <Popover
        trigger="click"
        placement="bottomRight"
        title="界面皮肤"
        content={content}
        open={open}
        onOpenChange={(next) => { setOpen(next); if (!next) cancel(); }}
      >
        {trigger}
      </Popover>
      {designing && (
        <div className="skin-design-panel" role="dialog" aria-label="设计我的皮肤">
          <CustomSkinEditor />
        </div>
      )}
    </>
  );
};

export default SkinPicker;
