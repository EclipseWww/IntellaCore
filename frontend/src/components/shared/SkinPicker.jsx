import React, { useState } from 'react';
import { Button, Popover, message } from 'antd';
import { BgColorsOutlined, CheckOutlined } from '@ant-design/icons';
import { SKINS, saveMySkin, useSkin } from '../../theme/skin';
import './SkinPicker.css';

/**
 * 顶栏的“界面皮肤”按钮：每个人选择自己的皮肤，选择后立即保存并切换。
 * variant：teacher 教师顶栏（极简皮肤下的文字按钮，液态玻璃下的圆形按钮）；student 学生顶栏的圆形按钮。
 */
const SkinPicker = ({ variant = 'teacher', glass = false }) => {
  const skin = useSkin();
  const [saving, setSaving] = useState(false);

  const choose = async (value) => {
    if (value === skin || saving) return;
    setSaving(true);
    try {
      await saveMySkin(value);
    } catch (e) {
      message.error('保存失败，请稍后再试');
    } finally {
      setSaving(false);
    }
  };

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
            onClick={() => choose(s.value)}
          >
            <span className={`skin-swatch skin-swatch-${s.value}`} aria-hidden="true"><i /><i /></span>
            <span className="skin-option-label">{s.label}</span>
            {active && <CheckOutlined className="skin-option-check" />}
          </button>
        );
      })}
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
