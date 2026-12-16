// Teacher-side editing of parsed Office grading rules: delete a rule or one of its
// detail checks, and change a simple expected value (number / text / true-false).

const isPrimitive = value => value === null || ['string', 'number', 'boolean'].includes(typeof value);

// PPT values shown with converted units or special wording are not edited as raw values.
const PPT_EDITABLE = ['backgroundProperty', 'objectProperty', 'tableProperty', 'showProperty'];
const PPT_SPECIAL = ['cx', 'cy', 'x', 'y', 'opacity', 'imageHash', 'showType'];

export function getEditableValue(rule) {
  if (!rule || rule.type === 'group' || rule.type === 'criteriaGroup') return null;
  if (PPT_EDITABLE.includes(rule.type)) {
    const expected = rule.expected;
    if (!expected || typeof expected !== 'object' || !('value' in expected)) return null;
    if (PPT_SPECIAL.includes(expected.property) || !isPrimitive(expected.value)) return null;
    return { value: expected.value };
  }
  if (['cell', 'row', 'column', 'chart'].includes(rule.type) && isPrimitive(rule.expected)) return { value: rule.expected };
  return null;
}

export function setEditableValue(rule, value) {
  const expected = PPT_EDITABLE.includes(rule.type) ? { ...rule.expected, value } : value;
  return { ...rule, expected, summary: `要求：${JSON.stringify(value)}`, edited: true };
}

const columnNumber = letters => letters.split('').reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

// Same wording as the backend grouping: "A1:A5、B2，6 个单元格／12 项检查；<rest>".
function refreshExcelGroup(group) {
  const children = group.children || [];
  const addresses = [...new Set(children.map(c => c.address))];
  const ranges = [];
  if (children[0]?.type === 'cell') {
    const columns = new Map();
    addresses.forEach(address => {
      const m = String(address).match(/^([A-Z]+)(\d+)$/);
      if (!m) { ranges.push(String(address)); return; }
      if (!columns.has(m[1])) columns.set(m[1], []);
      columns.get(m[1]).push(Number(m[2]));
    });
    [...columns.entries()].sort((a, b) => columnNumber(a[0]) - columnNumber(b[0])).forEach(([col, rows]) => {
      rows.sort((a, b) => a - b);
      let start = rows[0], end = start;
      for (const row of [...rows.slice(1), Infinity]) {
        if (row === end + 1) { end = row; continue; }
        ranges.push(start === end ? `${col}${start}` : `${col}${start}:${col}${end}`);
        start = end = row;
      }
    });
  } else ranges.push(...addresses.map(String));
  const location = ranges.join('、');
  const short = location.length > 90 ? location.slice(0, 90) + '…' : location;
  const summary = String(group.summary || '');
  const rest = summary.includes('；') ? summary.slice(summary.indexOf('；')) : '';
  return { ...group, summary: `${short}，${addresses.length} 个单元格／${children.length} 项检查${rest}`, checkCount: children.length };
}

const refresh = group => group.type === 'group' ? refreshExcelGroup(group) : group;

// Checks removed together with child `childIndex`: a function-calculation cell is
// graded on formula and result together, so both go.
export function childrenToDelete(rule, childIndex) {
  const children = rule.children || [];
  const child = children[childIndex];
  if (!child) return [];
  if (!rule.requireFormulaAndResult) return [childIndex];
  return children.map((c, i) => (c.address === child.address ? i : -1)).filter(i => i >= 0);
}

export function deleteRule(rules, ruleIndex, childIndex) {
  if (childIndex === undefined || childIndex === null) return rules.filter((_, i) => i !== ruleIndex);
  const rule = rules[ruleIndex];
  if (!rule) return rules;
  const remove = new Set(childrenToDelete(rule, childIndex));
  const children = (rule.children || []).filter((_, i) => !remove.has(i));
  if (!children.length) return rules.filter((_, i) => i !== ruleIndex);
  return rules.map((r, i) => (i === ruleIndex ? refresh({ ...r, children }) : r));
}

export function editRule(rules, ruleIndex, childIndex, value) {
  return rules.map((rule, i) => {
    if (i !== ruleIndex) return rule;
    if (childIndex === undefined || childIndex === null) return setEditableValue(rule, value);
    return { ...rule, children: rule.children.map((c, j) => (j === childIndex ? setEditableValue(c, value) : c)) };
  });
}
