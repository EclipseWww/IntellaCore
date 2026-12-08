import React, { useState } from 'react';
import { Button, Popover, message } from 'antd';
import { BgColorsOutlined, CheckOutlined } from '@ant-design/icons';
import { SKINS, saveMySkin, useSkin } from '../../theme/skin';
import './SkinPicker.css';

/**
 * 顶栏的“界面皮肤”按钮：教师选择自己的皮肤，选择后立即保存。
 * 负责的班级（行政班和自己负责的社团课）的学生也使用这个皮肤。
 */
const SkinPicker = ({ glass = false }) => {
  const skin = useSkin();
  const [saving, setSaving] = useState(false);

  const choose = async (value) => {
    if (value === skin || saving) return;
    setSaving(true);
    try {
      await saveMySkin(value);
      message.success('界面皮肤已保存，学生下次登录或刷新页面后生效');
    } catch (e) {
      message.error('保存失败，请稍后再试');
    } finally {
      setSaving(false);
    }
  };

  const content = (
    <div className="skin-picker">
      <p className="skin-picker-tip">
        你负责的班级（行政班和你负责的社团课）的学生也会使用这个皮肤，学生下次登录或刷新页面后生效；
        共同执教的班级按负责教师的设置。
      </p>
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
            <span className="skin-option-text"><strong>{s.label}</strong><span>{s.description}</span></span>
            {active && <CheckOutlined className="skin-option-check" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <Popover trigger="click" placement="bottomRight" title="界面皮肤" content={content}>
      {glass
        ? <button type="button" className="lg-skin-button" aria-label="界面皮肤" title="界面皮肤"><BgColorsOutlined /></button>
        : <Button type="link" icon={<BgColorsOutlined />} className="teacher-skin-button">界面皮肤</Button>}
    </Popover>
  );
};

export default SkinPicker;
