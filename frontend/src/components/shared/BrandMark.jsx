import React, { useMemo } from 'react';
import { useSkinState } from '../../theme/skin';
import { brandMarkUrl } from '../../theme/brandMark';

/** 网站图标，颜色跟着当前配色（见 theme/brandMark.js）；variant="teacher" 时原色为教师端的单色绿 */
const BrandMark = ({ variant = 'site', className, size }) => {
  const { palette } = useSkinState();
  const src = useMemo(() => brandMarkUrl(palette, variant), [palette, variant]);
  return <img className={className} src={src} alt="" width={size} height={size} />;
};

export default BrandMark;
