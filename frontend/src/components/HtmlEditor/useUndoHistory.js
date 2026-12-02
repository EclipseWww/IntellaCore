import { useRef, useState, useCallback } from 'react';

// 最多保留的步数和总字符数（代码很长时少留几步，避免占用过多内存）
const MAX_STEPS = 200;
const MAX_TOTAL_CHARS = 5 * 1024 * 1024;
// 连续输入时，停顿不超过这么久的算同一步（像常见编辑器那样一次撤销一段，而不是一个字）
const TYPING_GROUP_MS = 1000;

/**
 * 代码编辑器的撤销 / 重做记录。
 * 浏览器自带的撤销在程序修改文本框内容（Tab 缩进、插入标签、套用模板）后会被清空，所以自己记录。
 * 每次修改前调用 record(当前代码, 类型)；连续打字合并为一步，其他修改（插入、缩进、模板）各算一步。
 */
export default function useUndoHistory() {
    const past = useRef([]);
    const future = useRef([]);
    const last = useRef({ kind: null, at: 0 });
    // 记录变化时刷新撤销 / 重做按钮的可用状态
    const [, setTick] = useState(0);
    const touch = () => setTick(t => t + 1);

    const trim = () => {
        let total = past.current.reduce((sum, code) => sum + code.length, 0);
        while (past.current.length > MAX_STEPS || (past.current.length > 1 && total > MAX_TOTAL_CHARS)) {
            total -= past.current.shift().length;
        }
    };

    /** 修改前调用：记下修改前的代码 */
    const record = useCallback((codeBefore, kind = 'edit') => {
        const now = Date.now();
        const mergeTyping = kind === 'typing' && last.current.kind === 'typing' && now - last.current.at < TYPING_GROUP_MS;
        last.current = { kind, at: now };
        if (mergeTyping) return;
        if (past.current[past.current.length - 1] === codeBefore) return;
        past.current.push(codeBefore);
        future.current = [];
        trim();
        touch();
    }, []);

    /** 撤销：返回要恢复的代码，没有可撤销的返回 null */
    const undo = useCallback((currentCode) => {
        if (!past.current.length) return null;
        const previous = past.current.pop();
        future.current.push(currentCode);
        last.current = { kind: null, at: 0 };
        touch();
        return previous;
    }, []);

    /** 重做：返回要恢复的代码，没有可重做的返回 null */
    const redo = useCallback((currentCode) => {
        if (!future.current.length) return null;
        const next = future.current.pop();
        past.current.push(currentCode);
        last.current = { kind: null, at: 0 };
        touch();
        return next;
    }, []);

    /** 换了一份代码（如加载网页）时清空记录 */
    const reset = useCallback(() => {
        past.current = [];
        future.current = [];
        last.current = { kind: null, at: 0 };
        touch();
    }, []);

    return {
        record,
        undo,
        redo,
        reset,
        canUndo: past.current.length > 0,
        canRedo: future.current.length > 0
    };
}

/** 撤销 / 重做后光标放在改动处：找出两段代码不同的部分，返回新代码中改动结束的位置 */
export function changedCaret(before, after) {
    let start = 0;
    const max = Math.min(before.length, after.length);
    while (start < max && before[start] === after[start]) start += 1;
    let endBefore = before.length;
    let endAfter = after.length;
    while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
        endBefore -= 1;
        endAfter -= 1;
    }
    return endAfter;
}
