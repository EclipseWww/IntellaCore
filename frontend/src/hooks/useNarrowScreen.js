import { useEffect, useState } from 'react';

// 窗口宽度小于 width 时返回 true，随窗口缩放更新
export default function useNarrowScreen(width) {
  const [narrow, setNarrow] = useState(() => window.innerWidth < width);
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < width);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [width]);
  return narrow;
}
