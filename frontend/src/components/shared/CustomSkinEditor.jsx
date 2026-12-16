import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Collapse, ColorPicker, Modal, Segmented, Select, Slider, Spin, Table, Tabs, Tooltip, message } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import {
  CUSTOM_FIELDS, CUSTOM_GROUPS, CUSTOM_TEMPLATES, FONT_STACKS, normalizeCustomParams, templateParams,
} from '../../theme/customSkin';
import { codeReference, parseSkinCode, serializeSkinCode } from '../../theme/customSkinCode';
import { previewCustomSkin, saveCustomSkin, unlockCustomSkin, useSkinState } from '../../theme/skin';
import './CustomSkinEditor.css';

const SkinCodeEditor = lazy(() => import('./SkinCodeEditor'));

const errorText = e => e?.response?.data?.message || '保存失败，请稍后再试';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** 教程里的“动手试试”：点一下把这几行加到自己的代码里 */
const EXAMPLES = [
  { title: '圆滚滚', code: '--panel-radius: 32px;\n--radius: 16px;\n--button-shape: pill;\n--shadow: puffy;' },
  { title: '方方正正', code: '--panel-radius: 0px;\n--radius: 0px;\n--button-shape: square;\n--shadow: hard;\n--border-width: 2px;\n--border-color: strong;' },
  { title: '方格本', code: '--bg-style: grid;\n--bg-color: #fbfaf4;\n--bg-color-2: #9db7dc;\n--pattern-size: 20px;' },
  { title: '古风', code: '--font: song;\n--heading-font: kai;\n--letter-spacing: 2px;\n--table-style: lines;\n--quote-style: bar;' },
  { title: '霓虹', code: '--primary: #7a3cff;\n--secondary: #00b8d9;\n--shadow: glow;\n--shadow-strength: 80%;\n--button-style: gradient;' },
];

const Code = ({ children }) => <pre className="cse-pre">{children}</pre>;

/** 错误提示里的变量名用等宽字体显示（中文字体里 -- 会连成破折号） */
const withCode = text => String(text).split(/(--[\w-]+)/).map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part));

/** 一个参数的控件：颜色用取色器，数字用滑块，选项少的用分段按钮，多的用下拉框 */
const FieldControl = ({ field, value, onChange }) => {
  if (field.type === 'color') {
    return (
      <ColorPicker
        value={value}
        disabledAlpha
        format="hex"
        showText
        size="small"
        onChange={c => onChange(c.toHexString().toLowerCase())}
      />
    );
  }
  if (field.type === 'number') {
    return (
      <div className="cse-slider">
        <Slider min={field.min} max={field.max} step={field.step || 1} value={value} onChange={onChange} tooltip={{ open: false }} />
        <span className="cse-slider-value">{`${value}${field.unit || ''}`}</span>
      </div>
    );
  }
  if (field.options.length <= 4) {
    return <Segmented size="small" block value={value} onChange={onChange} options={field.options.map(o => ({ value: o.value, label: o.label }))} />;
  }
  const font = field.key === 'font' || field.key === 'headingFont';
  return (
    <Select
      size="small"
      value={value}
      onChange={onChange}
      className="cse-select"
      options={field.options.map(o => ({
        value: o.value,
        label: font ? <span style={{ fontFamily: FONT_STACKS[o.value] }}>{o.label}</span> : o.label,
      }))}
    />
  );
};

const ParamsPanel = ({ params, set }) => (
  <Collapse
    size="small"
    ghost
    defaultActiveKey={['color', 'background', 'panel']}
    items={CUSTOM_GROUPS.map(group => ({
      key: group.key,
      label: group.label,
      children: CUSTOM_FIELDS.filter(f => f.group === group.key).map(field => (
        <div className="cse-field" key={field.key}>
          <span className="cse-field-label">
            {field.label}
            {field.help && <Tooltip title={field.help}><QuestionCircleOutlined className="cse-help" /></Tooltip>}
          </span>
          <FieldControl field={field} value={params[field.key]} onChange={v => set({ ...params, [field.key]: v })} />
        </div>
      )),
    }))}
  />
);

const CodePanel = ({ code, errors, onChange }) => {
  const problems = errors.filter(e => !e.warning);
  return (
    <div className="cse-code">
      <div className="cse-code-box">
        <Suspense fallback={<Spin className="cse-code-loading" />}>
          <SkinCodeEditor value={code} onChange={onChange} />
        </Suspense>
      </div>
      {errors.length > 0 ? (
        <ul className="cse-errors" aria-label="代码里的问题">
          {errors.map((e, i) => (
            <li key={`${e.line}-${i}`} className={e.warning ? 'warning' : ''}>
              <span className="cse-error-line">{`第 ${e.line} 行`}</span>
              {withCode(e.message)}
            </li>
          ))}
        </ul>
      ) : <div className="cse-ok">代码没有问题</div>}
      {problems.length > 0 && <div className="cse-errors-note">写错的行不会生效</div>}
    </div>
  );
};

const referenceColumns = [
  { title: '变量', dataIndex: 'css', width: 140, render: v => <code>{v}</code> },
  { title: '作用', dataIndex: 'label', render: (v, row) => (row.help ? `${v}（${row.help}）` : v) },
  { title: '能写', dataIndex: 'accepts' },
];

const TutorialPanel = ({ onTry }) => {
  const rows = useMemo(() => codeReference(), []);
  return (
    <div className="cse-tutorial">
      <section>
        <h4>1. 皮肤代码长什么样</h4>
        <p>每一行设置一个参数：变量名、冒号、值、分号。变量名都以两个减号 <code>--</code> 开头。</p>
        <Code>{':root {\n  --primary: #d94f8a;   /* 主色 */\n  --panel-radius: 24px; /* 面板圆角 */\n  --shadow: soft;       /* 阴影 */\n}'}</Code>
        <p>外面的 <code>{':root { }'}</code> 可写可不写。没写到的参数用默认值。</p>
      </section>
      <section>
        <h4>2. 颜色</h4>
        <p><code>#</code> 后面 6 位，每两位依次是红、绿、蓝，从 00（没有）到 ff（最多），只能用 0-9 和 a-f。</p>
        <div className="cse-colors">
          {[['#ff0000', '红'], ['#00a050', '绿'], ['#2060ff', '蓝'], ['#ffffff', '白'], ['#1f2633', '深灰']].map(([hex, name]) => (
            <span key={hex}><i style={{ background: hex }} />{`${hex} ${name}`}</span>
          ))}
        </div>
        <p>不知道怎么写？先在“调参数”里用取色器挑，再切到“写代码”看它写成了什么。</p>
      </section>
      <section>
        <h4>3. 数字和单位</h4>
        <p><code>px</code> 是像素，<code>%</code> 是百分比，<code>deg</code> 是角度。数字和单位之间不要空格，0 可以不写单位。</p>
        <Code>{'--radius: 12px;\n--shadow-strength: 60%;\n--bg-angle: 90deg;'}</Code>
      </section>
      <section>
        <h4>4. 关键字</h4>
        <p>有些参数只能从几个英文单词里选，比如阴影 <code>--shadow</code> 可以写 none、soft、float、hard、puffy、glow。能写什么看下面的变量表。在冒号后面按 Ctrl+空格 也会提示。</p>
      </section>
      <section>
        <h4>5. 注释</h4>
        <p><code>/*</code> 和 <code>*/</code> 之间的文字是写给自己看的，不会生效，可以用来记笔记。</p>
      </section>
      <section>
        <h4>6. 写错了怎么办</h4>
        <p>写错的那一行左边会出现红点、下面画红色波浪线，代码下方会列出第几行、哪里不对。常见的错误：</p>
        <ul>
          <li>行末忘了分号 <code>;</code></li>
          <li>变量名拼错，如 <code>--primay</code>（会提示你正确的写法）</li>
          <li>忘了单位，如 <code>--radius: 12;</code> 应写成 <code>12px</code></li>
          <li>数字超出范围，如圆角最大 20px</li>
        </ul>
      </section>
      <section>
        <h4>7. 动手试试</h4>
        <div className="cse-examples">
          {EXAMPLES.map(ex => (
            <div className="cse-example" key={ex.title}>
              <div className="cse-example-head">
                <span>{ex.title}</span>
                <Button size="small" onClick={() => onTry(ex.code)}>试试</Button>
              </div>
              <Code>{ex.code}</Code>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h4>变量表</h4>
        <Table size="small" pagination={false} rowKey="css" columns={referenceColumns} dataSource={rows} className="cse-reference" />
      </section>
    </div>
  );
};

/**
 * 设计自己的皮肤：调参数、写代码（CSS 变量的写法，带教程）两种方式改同一份参数，整页实时预览。
 * 学生第一次保存时花积分解锁（customPrice），以后随便改；教师、管理员免费。
 * 关闭（取消）时恢复原来的皮肤。学生的“界面外观”页和教师顶栏的皮肤框都用它。
 */
const CustomSkinEditor = ({ onClose }) => {
  const s = useSkinState();
  const initial = useRef(s.custom ? normalizeCustomParams(s.custom) : templateParams('fresh'));
  const [params, setParams] = useState(initial.current);
  const [tab, setTab] = useState('params');
  const [code, setCode] = useState(() => serializeSkinCode(initial.current));
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const saved = useRef(false);
  const locked = !s.customUnlocked;

  useEffect(() => { previewCustomSkin(params); }, [params]);
  useEffect(() => () => { if (!saved.current) previewCustomSkin(null); }, []);

  const set = (next) => setParams(normalizeCustomParams(next));

  const showTab = (key) => {
    // 切到代码时按当前参数重新生成代码；参数没变就保留自己写的注释和顺序
    if (key === 'code' && !same(parseSkinCode(code).params, params)) {
      setCode(serializeSkinCode(params));
      setErrors([]);
    }
    setTab(key);
  };

  const editCode = (text) => {
    setCode(text);
    const result = parseSkinCode(text);
    setErrors(result.errors);
    setParams(result.params);
  };

  const applyTemplate = (value) => {
    const next = templateParams(value);
    setParams(next);
    setCode(serializeSkinCode(next));
    setErrors([]);
  };

  const trySnippet = (snippet) => {
    const base = tab === 'code' ? code : serializeSkinCode(params);
    const text = `${base.replace(/\n?\}\s*$/, '')}\n\n  /* 试试 */\n${snippet.split('\n').map(l => `  ${l}`).join('\n')}\n}`;
    editCode(text);
    setTab('code');
  };

  const save = async () => {
    setSaving(true);
    try {
      if (locked) await unlockCustomSkin();
      await saveCustomSkin(params);
      saved.current = true;
      message.success('已换上我的皮肤');
      onClose?.();
    } catch (e) {
      message.error(errorText(e));
      previewCustomSkin(params);
    } finally {
      setSaving(false);
    }
  };

  const confirmSave = () => {
    if (!locked) { save(); return; }
    Modal.confirm({
      title: '解锁自定义皮肤',
      content: `花 ${s.customPrice} 积分解锁，以后修改不再花积分。`,
      okText: `${s.customPrice} 积分解锁`,
      cancelText: '再想想',
      onOk: save,
    });
  };

  const cancel = () => {
    previewCustomSkin(null);
    onClose?.();
  };

  return (
    <div className="cse">
      <div className="cse-head">
        <span className="cse-title">设计我的皮肤</span>
        <Select
          size="small"
          placeholder="换个模板"
          value={null}
          onChange={applyTemplate}
          className="cse-template"
          options={CUSTOM_TEMPLATES.map(t => ({ value: t.value, label: t.label }))}
          aria-label="模板"
        />
      </div>
      <Tabs
        activeKey={tab}
        onChange={showTab}
        className="cse-tabs"
        items={[
          { key: 'params', label: '调参数', children: <ParamsPanel params={params} set={set} /> },
          { key: 'code', label: '写代码', children: <CodePanel code={code} errors={errors} onChange={editCode} /> },
          { key: 'tutorial', label: '代码教程', children: <TutorialPanel onTry={trySnippet} /> },
        ]}
      />
      <div className="cse-foot">
        <Button onClick={cancel} disabled={saving}>取消</Button>
        <Button type="primary" onClick={confirmSave} loading={saving}>
          {locked ? `${s.customPrice} 积分解锁并使用` : '保存并使用'}
        </Button>
      </div>
    </div>
  );
};

export default CustomSkinEditor;
