import React, { Suspense, lazy, useEffect, useRef } from 'react';

// liquid-glass-react 只在液态玻璃皮肤下加载，默认皮肤不下载这部分代码
const LiquidGlass = lazy(() => import('liquid-glass-react'));

// liquid-glass-react 1.1.1 的滤镜最后把 RGB 三个通道拆开再用 screen 合并（色差效果），
// 在 Chrome 里合并结果整体发灰。这里让滤镜直接输出完整颜色的折射结果 RED_DISPLACED，
// 只少了边缘很淡的色差。升级 liquid-glass-react 时需要重新检查。
const useFullColorRefraction = (ref) => {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const fix = () => root.querySelectorAll('filter').forEach((filter) => {
      const last = filter.lastElementChild;
      if (!last || !filter.querySelector('[result="RED_DISPLACED"]') || last.getAttribute('in') === 'RED_DISPLACED') return;
      last.setAttribute('in', 'RED_DISPLACED');
      last.setAttribute('in2', 'RED_DISPLACED');
    });
    fix();
    // 玻璃是懒加载的，加载完成后才会出现滤镜
    const observer = new MutationObserver(fix);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [ref]);
};

/**
 * 顶栏用的液态玻璃药丸。
 * liquid-glass-react 的玻璃用绝对定位加 translate(-50%,-50%) 居中摆放，
 * 所以这里先放一份看不见的内容撑出宽度，再把玻璃居中叠在上面。
 * 玻璃只在挂载和窗口缩放时测量尺寸，内容变化时请换 key 让它重新挂载。
 */
const LiquidGlassPill = ({ children, className = '', padding = '0 16px' }) => {
  const ref = useRef(null);
  useFullColorRefraction(ref);
  return (
    <span ref={ref} className={`lg-pill ${className}`}>
      <span className="lg-pill-sizer" aria-hidden="true" style={{ padding }}>{children}</span>
      <Suspense fallback={<span className="lg-pill-fallback" style={{ padding }}>{children}</span>}>
        <LiquidGlass
          cornerRadius={20}
          padding={padding}
          displacementScale={48}
          blurAmount={0.08}
          saturation={150}
          aberrationIntensity={1.5}
          elasticity={0}
          style={{ position: 'absolute', top: '50%', left: '50%' }}
        >
          {children}
        </LiquidGlass>
      </Suspense>
    </span>
  );
};

export default LiquidGlassPill;
