import { useEffect } from 'react';
import { getSiteName } from '../utils/siteBranding';

const usePageTitle = (title) => {
  useEffect(() => {
    const user = JSON.parse(localStorage.getItem('user'));
    if (user) {
      // 构建用户标识（姓名+座位号）
      const userIdentifier = user.seatNumber 
        ? `${user.name}(${user.seatNumber})`
        : user.name;

      // 如果提供了特定标题，使用 "学生姓名(座位号) - 特定标题"
      if (title) {
        document.title = `${userIdentifier} - ${title}`;
      } else {
        // 如果没有提供标题，只使用 "学生姓名(座位号) - 网站名称"
        document.title = `${userIdentifier} - ${getSiteName()}`;
      }
    } else {
      // 如果没有用户信息，使用默认标题
      document.title = title || getSiteName();
    }

    // 清理函数：组件卸载时恢复默认标题
    return () => {
      document.title = getSiteName();
    };
  }, [title]);
};

export default usePageTitle; 