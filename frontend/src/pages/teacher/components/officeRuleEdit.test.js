import { deleteRule, editRule, getEditableValue } from './officeRuleEdit';

const cell = (address, property, expected) => ({ type: 'cell', sheet: 'S', address, property, expected, summary: `要求：${JSON.stringify(expected)}` });
const fnGroup = () => ({
  type: 'group', requireFormulaAndResult: true, sheet: 'S', title: 'S 函数计算（COUNTIF）',
  summary: 'G16:G18，3 个单元格／6 项检查；每格须使用对应函数且计算结果正确；手填数字不得分',
  children: ['G16', 'G17', 'G18'].flatMap(a => [cell(a, 'value', 10), cell(a, 'formula', 'COUNTIF(G3:G12,">=80")')])
});

test('deleting a cell from a function group removes its formula and value checks', () => {
  const rules = [fnGroup()];
  const next = deleteRule(rules, 0, 4);
  expect(next[0].children.map(c => c.address)).toEqual(['G16', 'G16', 'G17', 'G17']);
  expect(next[0].summary).toBe('G16:G17，2 个单元格／4 项检查；每格须使用对应函数且计算结果正确；手填数字不得分');
  expect(next[0].checkCount).toBe(4);
});

test('deleting the last detail removes the whole rule; plain rules delete directly', () => {
  const group = { type: 'group', summary: 'A1，1 个单元格／1 项检查；加粗', children: [cell('A1', 'font.bold', true)] };
  expect(deleteRule([group, cell('B1', 'value', 1)], 0, 0)).toHaveLength(1);
  expect(deleteRule([group, cell('B1', 'value', 1)], 1)).toEqual([group]);
});

test('editing a detail value updates expected and requirement text', () => {
  const next = editRule([fnGroup()], 0, 4, 12);
  expect(next[0].children[4].expected).toBe(12);
  expect(next[0].children[4].summary).toBe('要求：12');
});

test('only simple values are editable', () => {
  expect(getEditableValue(cell('A1', 'fill', { type: 'pattern' }))).toBeNull();
  expect(getEditableValue(fnGroup())).toBeNull();
  expect(getEditableValue({ type: 'showProperty', expected: { property: 'loop', value: true } })).toEqual({ value: true });
  expect(getEditableValue({ type: 'objectProperty', expected: { property: 'cx', value: 100 } })).toBeNull();
  expect(editRule([{ type: 'tableProperty', expected: { table: 0, property: 'text', value: 'a' } }], 0, null, 'b')[0].expected).toEqual({ table: 0, property: 'text', value: 'b' });
});
