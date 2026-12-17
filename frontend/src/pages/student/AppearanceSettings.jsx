import React, { useState } from 'react';
import { Button, Checkbox, Input, Progress, Radio, Segmented, Switch, Tabs, Tag, Typography } from 'antd';
import { CheckOutlined, EditOutlined, SearchOutlined } from '@ant-design/icons';
import { SKINS } from '../../theme/skin';
import { swatchColors } from '../../theme/palette';
import { CustomColorButton, CustomSwatch, SkinSwatch, swatchStyle } from '../../components/shared/SkinPicker';
import CustomSkinEditor from '../../components/shared/CustomSkinEditor';
import { openCustomSkinEditor, useCustomSkinSession } from '../../components/shared/customSkinSession';
import { CUSTOM_SKIN } from '../../theme/customSkin';
import useSkinChooser, { paletteLabel } from '../../components/shared/useSkinChooser';
import MarkdownRenderer from '../../components/shared/MarkdownRenderer';
import './AppearanceSettings.css';

const { Title } = Typography;

const SAMPLE = `### 认识计算机

| 部件 | 作用 |
| --- | --- |
| CPU | 计算和指挥 |
| 内存 | 临时存放数据 |

> 想一想：手机里有哪些部件？

[观看微课](/preview.mp4)`;

/**
 * 学生的“界面外观”页：左边选外观和配色，右边是常用控件和课时内容的预览，选了马上能看到效果。
 * 换到没买过的配色先整页预览，底部确认栏点“200 积分”才扣分保存；离开页面时没确认的预览自动撤销。
 * 最后一张卡片是自己设计的皮肤：打开编辑器（调参数、写代码、教程）代替左栏，右边照常预览；第一次保存时花积分解锁。
 * 规则见 components/shared/useSkinChooser.js 和 CustomSkinEditor.jsx。
 */
const AppearanceSettings = () => {
  const chooser = useSkinChooser();
  const { s, saving, pending, shown, customs, presets, chooseSkin, choosePalette, confirm, cancel, isFree } = chooser;
  const { skin, def, price } = s;
  const [segment, setSegment] = useState('本周');
  const designing = !!useCustomSkinSession();

  const openEditor = () => { cancel(); openCustomSkinEditor(s.custom); };

  const status = (value) => {
    if (value === shown) return pending ? '预览中' : '使用中';
    if (isFree(value)) return value === 'default' ? '免费' : '已拥有';
    return `${price} 积分`;
  };

  const paletteCard = (value, label) => {
    const active = value === shown;
    return (
      <button
        type="button"
        key={value}
        role="radio"
        aria-checked={active}
        className={`ap-palette${active ? ' active' : ''}${isFree(value) ? '' : ' paid'}`}
        disabled={saving}
        onClick={() => choosePalette(value)}
      >
        <span className="ap-palette-dot" style={swatchStyle(swatchColors(value, def))} aria-hidden="true" />
        <span className="ap-palette-name">{label}</span>
        <span className="ap-palette-status">{status(value)}</span>
      </button>
    );
  };

  return (
    <div className="appearance-page">
      <Title level={2} className="ap-title">界面外观</Title>
      <div className="ap-layout">
        {designing ? (
          <div className="ap-editor"><CustomSkinEditor /></div>
        ) : (
        <div className="ap-choices">
          <section className="ap-section">
            <div className="ap-caption">外观</div>
            <div className="ap-skins">
              {SKINS.map(item => {
                const active = item.value === skin;
                return (
                  <button
                    type="button"
                    key={item.value}
                    className={`ap-skin${active ? ' active' : ''}`}
                    aria-pressed={active}
                    disabled={saving}
                    onClick={() => chooseSkin(item.value)}
                  >
                    <span className="ap-skin-thumb"><SkinSwatch value={item.value} /></span>
                    <span className="ap-skin-name">
                      {item.label}
                      {active && <CheckOutlined />}
                    </span>
                    {item.fixedPalette && <span className="ap-skin-note">固定配色</span>}
                  </button>
                );
              })}
              <button
                type="button"
                className={`ap-skin ap-skin-mine${skin === CUSTOM_SKIN ? ' active' : ''}`}
                aria-pressed={skin === CUSTOM_SKIN}
                disabled={saving}
                onClick={() => (s.custom ? chooseSkin(CUSTOM_SKIN) : openEditor())}
              >
                <span className="ap-skin-thumb"><CustomSwatch params={s.custom} /></span>
                <span className="ap-skin-name">
                  {s.custom ? '我的皮肤' : '自己设计'}
                  {skin === CUSTOM_SKIN && <CheckOutlined />}
                </span>
                {!s.customUnlocked && <span className="ap-skin-note ap-skin-price">{`${s.customPrice} 积分解锁`}</span>}
              </button>
            </div>
            {s.custom && (
              <Button icon={<EditOutlined />} className="ap-design" onClick={openEditor}>修改我的皮肤</Button>
            )}
          </section>

          {!def.fixedPalette && (
            <section className="ap-section">
              <div className="ap-caption">配色</div>
              <div className="ap-palettes" role="radiogroup" aria-label="配色">
                {presets.map(p => paletteCard(p.value, p.label))}
                {customs.map(hex => paletteCard(hex, '自定义'))}
              </div>
              <CustomColorButton chooser={chooser} placement="bottomLeft" className="skin-custom ap-custom" />
            </section>
          )}
        </div>
        )}

        <section className="ap-preview" aria-label="预览">
          <div className="ap-caption">预览</div>
          <div className="ap-preview-body">
            <Tabs
              size="small"
              items={[{ key: 'a', label: '学习' }, { key: 'b', label: '作业' }, { key: 'c', label: '成绩' }]}
            />
            <div className="ap-row">
              <Button type="primary">提交作业</Button>
              <Button>保存草稿</Button>
              <Button type="link">查看要求</Button>
            </div>
            <div className="ap-row">
              <Input prefix={<SearchOutlined />} placeholder="搜索课程" className="ap-input" />
              <Segmented options={['今天', '本周', '本学期']} value={segment} onChange={setSegment} />
            </div>
            <div className="ap-row">
              <Switch defaultChecked />
              <Checkbox defaultChecked>已完成</Checkbox>
              <Radio.Group defaultValue="a" options={[{ value: 'a', label: '选项 A' }, { value: 'b', label: '选项 B' }]} />
              <Tag className="ap-tag-primary">Python</Tag>
              <Tag>打字</Tag>
            </div>
            <Progress percent={68} />
            <div className="ap-sample">
              <MarkdownRenderer content={SAMPLE} onVideoLinkClick={() => {}} />
            </div>
          </div>
        </section>
      </div>

      {pending && (
        <div className="ap-confirm" role="status">
          <span className="ap-palette-dot" style={swatchStyle(swatchColors(pending, def))} aria-hidden="true" />
          <span className="ap-confirm-label">{paletteLabel(pending)}</span>
          <Button onClick={cancel} disabled={saving}>取消</Button>
          <Button type="primary" onClick={confirm} loading={saving}>{`${price} 积分`}</Button>
        </div>
      )}
    </div>
  );
};

export default AppearanceSettings;
