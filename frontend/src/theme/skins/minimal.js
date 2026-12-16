/**
 * 极简：原来的白色外观，没有专门的皮肤样式。默认“原色”：不设置配色变量，各页面按原来的颜色显示
 * （学生页蓝色、教师工作台绿色）；选了别的配色后，主色、链接、选中状态等跟着配色走，中性色仍为纯灰。
 */
const minimal = {
  value: 'default',
  label: '极简',
  features: { floatingLayout: false, glassHeader: false, pageFrame: false },
  palettes: ['original', 'sky', 'green', 'violet', 'rose', 'orange', 'slate'],
  defaultPalette: 'original',
  customPalette: true,
  tintNeutrals: false,
};

export default minimal;
