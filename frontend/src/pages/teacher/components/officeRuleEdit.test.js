import { editRule, getEditableValue, includedCount, leaves, setChildIncluded, setLeaf } from './officeRuleEdit';

const cell = (address, property, expected) => ({ type: 'cell', sheet: 'S', address, property, expected, summary: `要求：${JSON.stringify(expected)}` });
const fnGroup = () => ({
  type: 'group', requireFormulaAndResult: true, enabled: true, sheet: 'S', title: 'S 函数计算（COUNTIF）',
  summary: 'G16:G18，3 个单元格／6 项检查；每格须使用对应函数且计算结果正确；手填数字不得分',
  children: ['G16', 'G17', 'G18'].flatMap(a => [cell(a, 'value', 10), cell(a, 'formula', 'COUNTIF(G3:G12,">=80")')])
});
const fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };

test('unticking a cell in a function group excludes its formula and value together', () => {
  const next = setChildIncluded([fnGroup()], 0, 4, false);
  expect(next[0].children.filter(c => c.excluded).map(c => c.address)).toEqual(['G18', 'G18']);
  expect(includedCount(next[0])).toBe(4);
  expect(next[0].children).toHaveLength(6);
  const back = setChildIncluded(next, 0, 5, true);
  expect(back[0].children.some(c => 'excluded' in c)).toBe(false);
});

test('unticking every detail switches the rule off; ticking one switches it back on', () => {
  let rules = [fnGroup()];
  [0, 2, 4].forEach(i => { rules = setChildIncluded(rules, 0, i, false); });
  expect(rules[0].enabled).toBe(false);
  rules = setChildIncluded(rules, 0, 2, true);
  expect(rules[0].enabled).toBe(true);
});

test('editing a detail value updates expected and requirement text', () => {
  const next = editRule([fnGroup()], 0, 4, 12);
  expect(next[0].children[4].expected).toBe(12);
  expect(next[0].children[4].summary).toBe('要求：12');
});

test('composite values edit field by field', () => {
  expect(leaves(fill).map(f => f.path.join('.'))).toEqual(['type', 'pattern', 'fgColor.argb']);
  expect(setLeaf(fill, ['fgColor', 'argb'], 'FF00FF00')).toEqual({ ...fill, fgColor: { argb: 'FF00FF00' } });
  expect(getEditableValue(cell('A1', 'fill', fill))).toEqual({ value: fill });
});

test('a grouped row with one shared requirement edits every cell', () => {
  const group = { type: 'group', summary: 'A1:A2，2 个单元格／2 项检查；要求：{}', children: [cell('A1', 'fill', fill), cell('A2', 'fill', fill)] };
  expect(getEditableValue(group)).toEqual({ value: fill });
  const green = { ...fill, fgColor: { argb: 'FF00FF00' } };
  const next = editRule([group], 0, null, green)[0];
  expect(next.children.map(c => c.expected)).toEqual([green, green]);
  expect(next.summary.startsWith('A1:A2，2 个单元格／2 项检查；要求：')).toBe(true);
  expect(getEditableValue({ ...group, children: [cell('A1', 'fill', fill), cell('A2', 'fill', green)] })).toBeNull();
  expect(getEditableValue(fnGroup())).toBeNull();
});

test('PPT edits only the value part', () => {
  expect(getEditableValue({ type: 'showProperty', expected: { property: 'loop', value: true } })).toEqual({ value: true });
  expect(getEditableValue({ type: 'objectProperty', expected: { property: 'cx', value: 100 } })).toBeNull();
  expect(editRule([{ type: 'tableProperty', expected: { table: 0, property: 'text', value: 'a' } }], 0, null, 'b')[0].expected).toEqual({ table: 0, property: 'text', value: 'b' });
});
