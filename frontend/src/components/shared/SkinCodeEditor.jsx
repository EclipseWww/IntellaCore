import React, { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { linter, lintGutter } from '@codemirror/lint';
import { autocompletion } from '@codemirror/autocomplete';
import { CUSTOM_FIELDS } from '../../theme/customSkin';
import { parseSkinCode } from '../../theme/customSkinCode';

/**
 * 自定义皮肤的代码编辑器（浅色 CodeMirror）：变量名、颜色、数字、关键字分别上色；
 * 写错的行画红色波浪线（提示来自 parseSkinCode）；输入 -- 或冒号后面会提示能写什么。
 */

const skinLanguage = StreamLanguage.define({
  startState: () => ({ comment: false }),
  token(stream, state) {
    if (state.comment) {
      if (stream.skipTo('*/')) { stream.match('*/'); state.comment = false; } else stream.skipToEnd();
      return 'comment';
    }
    if (stream.match('/*')) { state.comment = true; return 'comment'; }
    if (stream.eatSpace()) return null;
    if (stream.match(/^--[\w-]+/)) return 'propertyName';
    if (stream.match(/^#[0-9a-fA-F]{3,8}\b/)) return 'color';
    if (stream.match(/^-?\d+(\.\d+)?(px|%|deg)?/)) return 'number';
    if (stream.match(/^:root\b/)) return 'keyword';
    if (stream.match(/^[a-zA-Z]+/)) return 'atom';
    stream.next();
    return 'punctuation';
  },
});

const lintSource = view => parseSkinCode(view.state.doc.toString()).errors.map((e) => {
  const line = view.state.doc.line(Math.min(Math.max(e.line, 1), view.state.doc.lines));
  return { from: line.from, to: Math.max(line.to, line.from), severity: e.warning ? 'warning' : 'error', message: e.message };
});

const BY_CSS = new Map(CUSTOM_FIELDS.map(f => [f.css, f]));

const complete = (context) => {
  const line = context.state.doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);
  const valueMatch = /(--[\w-]+)\s*:\s*([\w#-]*)$/.exec(before);
  if (valueMatch) {
    const field = BY_CSS.get(valueMatch[1]);
    if (!field || field.type !== 'enum') return null;
    return {
      from: context.pos - valueMatch[2].length,
      options: field.options.map(o => ({ label: o.value, detail: o.label, apply: `${o.value};`, type: 'keyword' })),
    };
  }
  const nameMatch = context.matchBefore(/-[\w-]*/);
  if (!nameMatch && !context.explicit) return null;
  return {
    from: nameMatch ? nameMatch.from : context.pos,
    options: CUSTOM_FIELDS.map(f => ({ label: f.css, detail: f.label, apply: `${f.css}: `, type: 'property' })),
  };
};

const highlight = HighlightStyle.define([
  { tag: tags.propertyName, color: '#1d5fc4' },
  { tag: tags.color, color: '#b3247a' },
  { tag: tags.number, color: '#a1560e' },
  { tag: tags.atom, color: '#18794e' },
  { tag: tags.keyword, color: '#6f42c1' },
  { tag: tags.comment, color: '#8a929e', fontStyle: 'italic' },
]);

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '14px', background: '#fff' },
  '.cm-scroller': { fontFamily: "'Consolas', 'Monaco', 'Courier New', monospace", lineHeight: '1.6' },
  '&.cm-focused': { outline: 'none' },
  '.cm-gutters': { background: '#f6f7f9', borderRight: '1px solid #e7e9ee', color: '#9aa1ad' },
  '.cm-tooltip-lint': { fontFamily: "'Microsoft YaHei', 'PingFang SC', sans-serif" },
});

const SkinCodeEditor = ({ value, onChange }) => {
  const containerRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const syncing = useRef(false);
  onChangeRef.current = onChange;

  useEffect(() => {
    const view = new EditorView({
      parent: containerRef.current,
      state: EditorState.create({
        doc: value || '',
        extensions: [
          basicSetup,
          skinLanguage,
          syntaxHighlighting(highlight),
          theme,
          lintGutter(),
          linter(lintSource, { delay: 300 }),
          autocompletion({ override: [complete] }),
          EditorView.contentAttributes.of({ 'aria-label': '皮肤代码' }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !syncing.current) onChangeRef.current?.(update.state.doc.toString());
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => { view.destroy(); viewRef.current = null; };
    // 编辑器只创建一次，外部改代码（换模板、教程里的“试试”）由下面的 effect 同步
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    syncing.current = true;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value || '' } });
    syncing.current = false;
  }, [value]);

  return <div className="cse-code-editor" ref={containerRef} />;
};

export default SkinCodeEditor;
