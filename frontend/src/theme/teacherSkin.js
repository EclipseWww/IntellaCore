import { useEffect, useState } from 'react';
import { getSettings } from '../services/api';

// 教师工作台皮肤（管理员在“系统设置”里选择，保存在设置 ui.teacherSkin）
export const TEACHER_SKIN_KEY = 'ui.teacherSkin';
export const TEACHER_SKINS = [
  { value: 'default', label: '默认', description: '白色背景，适合所有浏览器和电脑' },
  { value: 'liquid-glass', label: '液态玻璃', description: '彩色背景上的半透明玻璃，顶栏有折射效果；需要 Chrome 或 Edge，旧电脑可能变慢' },
];

const CACHE_KEY = 'teacherSkin';
const isKnown = (value) => TEACHER_SKINS.some(s => s.value === value);
const cached = () => {
  const value = localStorage.getItem(CACHE_KEY);
  return isKnown(value) ? value : 'default';
};

// 先用上次的皮肤，避免页面闪一下，再从服务器读取最新设置
export const useTeacherSkin = () => {
  const [skin, setSkin] = useState(cached);
  useEffect(() => {
    let alive = true;
    getSettings(TEACHER_SKIN_KEY).then((s) => {
      const value = isKnown(s?.value) ? s.value : 'default';
      localStorage.setItem(CACHE_KEY, value);
      if (alive) setSkin(value);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return skin;
};
