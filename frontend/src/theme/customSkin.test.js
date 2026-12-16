import fs from 'fs';
import path from 'path';
import spec from './customSkinSpec.json';
import { buildCustomSkin, CUSTOM_TEMPLATES, DEFAULT_CUSTOM, normalizeCustomParams, templateParams } from './customSkin';
import { parseSkinCode, serializeSkinCode, codeReference } from './customSkinCode';
import { buildPalette } from './palette';

describe('自定义皮肤参数', () => {
  test('前后端的参数规格是同一份', () => {
    const backend = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../backend/src/config/customSkinSpec.json'), 'utf8'));
    expect(backend).toEqual(spec);
  });

  test('参数按规格整理：颜色转小写、数字限制在范围内、选项不对用默认值、多余的丢掉', () => {
    const p = normalizeCustomParams({ primary: '#ABCDEF', radius: 99, panelRadius: 3.6, shadow: 'url(x)', evil: 1 });
    expect(p.primary).toBe('#abcdef');
    expect(p.radius).toBe(20);
    expect(p.panelRadius).toBe(4);
    expect(p.shadow).toBe(DEFAULT_CUSTOM.shadow);
    expect(p.evil).toBeUndefined();
    expect(Object.keys(p)).toHaveLength(spec.fields.length);
  });

  test('每个模板、每个选项都能生成变量，变量里没有 undefined', () => {
    const variants = [...CUSTOM_TEMPLATES.map(t => templateParams(t.value))];
    spec.fields.filter(f => f.type === 'enum').forEach((f) => {
      f.options.forEach(o => variants.push({ ...DEFAULT_CUSTOM, [f.key]: o.value }));
    });
    variants.forEach((params) => {
      const def = buildCustomSkin(params);
      const vars = def.vars(buildPalette(def.defaultPalette));
      Object.entries(vars).forEach(([name, value]) => {
        expect(typeof value).toBe('string');
        expect(value).not.toMatch(/undefined|NaN/);
        expect(name.startsWith('--')).toBe(true);
      });
      expect(def.antd().token.borderRadius).toBe(params.radius);
    });
  });

  test('外观定义：固定用自己的主色、辅助色；按钮形状决定按钮圆角', () => {
    const def = buildCustomSkin({ primary: '#d94f8a', secondary: '#9b6ce0', buttonShape: 'pill', radius: 4 });
    expect(def.value).toBe('custom');
    expect(def.fixedPalette).toBe(true);
    expect(def.defaultPalette).toEqual({ primary: '#d94f8a', secondary: '#9b6ce0' });
    expect(def.antd().components.Button.borderRadius).toBe(999);
    expect(buildCustomSkin({ buttonShape: 'square' }).antd().components.Button.borderRadius).toBe(0);
  });
});

describe('代码模式', () => {
  test('代码和参数可以来回转换', () => {
    const params = templateParams('notebook');
    const { params: back, errors } = parseSkinCode(serializeSkinCode(params));
    expect(errors).toEqual([]);
    expect(back).toEqual(params);
  });

  test('可以不包 :root，注释、简写颜色、颜色英文名、0 不写单位都可以', () => {
    const { params, errors } = parseSkinCode('/* 我的皮肤 */\n--primary: #f0a;\n--text: black; /* 黑字 */\n--radius: 0;\n--panel-radius: 24px;');
    expect(errors).toEqual([]);
    expect(params.primary).toBe('#ff00aa');
    expect(params.text).toBe('#000000');
    expect(params.radius).toBe(0);
    expect(params.panelRadius).toBe(24);
    expect(params.shadow).toBe(DEFAULT_CUSTOM.shadow);
  });

  test('写错时给出行号和中文提示，写错的行不生效，其它行照常', () => {
    const code = [
      ':root {',
      '  --primay: #123456;',
      '  --radius: 30px;',
      '  --panel-radius: 12;',
      '  --shadow: sofy;',
      '  --bg-color: 123456;',
      '  --font: kai',
      '  --button-shape: 胶囊;',
      '}',
    ].join('\n');
    const { params, errors } = parseSkinCode(code);
    const byLine = Object.fromEntries(errors.map(e => [e.line, e.message]));
    expect(byLine[2]).toMatch('--primary');
    expect(byLine[3]).toMatch('0px 到 20px');
    expect(byLine[4]).toMatch('单位');
    expect(byLine[5]).toMatch('soft');
    expect(byLine[6]).toMatch('#');
    expect(byLine[7]).toMatch('分号');
    expect(params.font).toBe('kai'); // 少分号只是提醒，值照样生效
    expect(byLine[8]).toMatch('pill');
    expect(params.primary).toBe(DEFAULT_CUSTOM.primary);
  });

  test('括号和注释没写完整时提示', () => {
    expect(parseSkinCode(':root {\n--radius: 4px;').errors[0].message).toMatch('少了一个 }');
    expect(parseSkinCode('--radius: 4px;\n/* 没结束').errors[0].message).toMatch('注释');
    expect(parseSkinCode('radius: 4px;').errors[0].message).toMatch('--radius');
  });

  test('教程变量表覆盖所有参数', () => {
    const rows = codeReference();
    expect(rows).toHaveLength(spec.fields.length);
    expect(rows.find(r => r.css === '--radius').accepts).toBe('0px ~ 20px');
  });
});
