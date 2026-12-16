// Teacher-side editing of parsed Office grading rules: tick / untick detail checks
// and change an expected value.

const isPrimitive = value => value === null || ['string', 'number', 'boolean'].includes(typeof value);

// PPT: only the `value` part is editable; the rest locates the slide object.
// Values shown with converted units or special wording stay as generated.
const PPT_EDITABLE = ['backgroundProperty', 'objectProperty', 'tableProperty', 'showProperty'];
const PPT_SPECIAL = ['cx', 'cy', 'x', 'y', 'opacity', 'imageHash', 'showType'];

// Leaf fields of a composite value, e.g. fill → pattern, fgColor.argb.
export function leaves(value, path = []) {
  if (isPrimitive(value)) return [{ path, value }];
  if (!value || typeof value !== 'object') return [];
  return Object.keys(value).flatMap(key => leaves(value[key], [...path, key]));
}

export function setLeaf(value, path, leaf) {
  if (!path.length) return leaf;
  const [key, ...rest] = path;
  const copy = Array.isArray(value) ? [...value] : { ...value };
  copy[key] = setLeaf(value[key], rest, leaf);
  return copy;
}

const editableTarget = value => isPrimitive(value) || (value && typeof value === 'object' && leaves(value).length > 0);

export function getEditableValue(rule) {
  if (!rule || rule.type === 'criteriaGroup') return null;
  if (rule.type === 'group') {
    // A grouped row is one requirement applied to many cells; editable when every
    // cell shares it. Function groups differ per cell, so they are edited per cell.
    const children = rule.children || [];
    if (rule.requireFormulaAndResult || !children.length) return null;
    const first = getEditableValue(children[0]);
    if (!first || children.some(c => !getEditableValue(c) || JSON.stringify(c.expected) !== JSON.stringify(children[0].expected))) return null;
    return first;
  }
  if (PPT_EDITABLE.includes(rule.type)) {
    const expected = rule.expected;
    if (!expected || typeof expected !== 'object' || !('value' in expected)) return null;
    if (PPT_SPECIAL.includes(expected.property) || !editableTarget(expected.value)) return null;
    return { value: expected.value };
  }
  if (['cell', 'row', 'column', 'chart'].includes(rule.type) && editableTarget(rule.expected)) return { value: rule.expected };
  return null;
}

export function setEditableValue(rule, value) {
  if (rule.type === 'group') {
    const summary = String(rule.summary || '');
    const head = summary.includes('；') ? summary.slice(0, summary.indexOf('；')) : summary;
    return { ...rule, children: rule.children.map(c => setEditableValue(c, value)), summary: `${head}；要求：${JSON.stringify(value)}`, edited: true };
  }
  const expected = PPT_EDITABLE.includes(rule.type) ? { ...rule.expected, value } : value;
  return { ...rule, expected, summary: `要求：${JSON.stringify(value)}`, edited: true };
}

// Checks switched together with child `childIndex`: a function-calculation cell is
// graded on formula and result together, so both follow the same switch.
export function linkedChildren(rule, childIndex) {
  const children = rule.children || [];
  const child = children[childIndex];
  if (!child) return [];
  if (!rule.requireFormulaAndResult) return [childIndex];
  return children.map((c, i) => (c.address === child.address ? i : -1)).filter(i => i >= 0);
}

// `excluded` (not `enabled`) marks a detail the teacher unticked: some generated
// details are enabled:false yet graded once their group is switched on.
export function setChildIncluded(rules, ruleIndex, childIndex, included) {
  return rules.map((rule, i) => {
    if (i !== ruleIndex) return rule;
    const linked = new Set(linkedChildren(rule, childIndex));
    const children = rule.children.map((c, j) => {
      if (!linked.has(j)) return c;
      const { excluded, ...rest } = c;
      return included ? rest : { ...rest, excluded: true };
    });
    const anyIncluded = children.some(c => !c.excluded);
    return { ...rule, children, enabled: anyIncluded ? (included ? true : rule.enabled) : false };
  });
}

export const includedCount = rule => (rule.children || []).filter(c => !c.excluded).length;

export function editRule(rules, ruleIndex, childIndex, value) {
  return rules.map((rule, i) => {
    if (i !== ruleIndex) return rule;
    if (childIndex === undefined || childIndex === null) return setEditableValue(rule, value);
    return { ...rule, children: rule.children.map((c, j) => (j === childIndex ? setEditableValue(c, value) : c)) };
  });
}
