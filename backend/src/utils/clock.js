/**
 * 系统时间校对：服务器（或 Docker 宿主机）时钟不准、又无法在本机改时间时，管理员可在“系统设置”里校对。
 * 校对结果是相对本机时钟的偏移（毫秒），存在设置 system.clockOffsetMs 里，启动时读回。
 * 偏移不为 0 时替换全局 Date：new Date()、Date.now() 和 Date() 都加上偏移，其余用法（带参数构造、parse、UTC）不变，
 * 所以截止时间、提交时间、定时任务等全部按校对后的时间算。偏移为 0 时不替换，行为和原来完全一样。
 */
const RealDate = global.Date;
const SETTING_KEY = 'system.clockOffsetMs';
const MAX_OFFSET_MS = 366 * 24 * 3600 * 1000;

let offsetMs = 0;
let installed = false;

function install() {
  function ClockDate(...args) {
    if (!new.target) return new RealDate(RealDate.now() + offsetMs).toString();
    return Reflect.construct(RealDate, args.length ? args : [RealDate.now() + offsetMs], new.target);
  }
  Object.setPrototypeOf(ClockDate, RealDate);
  ClockDate.prototype = RealDate.prototype;
  ClockDate.now = () => RealDate.now() + offsetMs;
  global.Date = ClockDate;
  installed = true;
}

function setOffset(ms) {
  const value = Math.round(Number(ms)) || 0;
  if (Math.abs(value) > MAX_OFFSET_MS) throw new Error('时间偏差超过一年，请检查服务器时钟');
  offsetMs = value;
  if (offsetMs && !installed) install();
}

const getOffset = () => offsetMs;
// 本机时钟（未校对）
const hostNow = () => RealDate.now();

// 启动时读回保存的偏移；读取失败不影响启动
async function loadOffset(Setting, logger) {
  try {
    const setting = await Setting.findOne({ key: SETTING_KEY });
    if (setting && Number(setting.value)) {
      setOffset(setting.value);
      logger?.info?.('已应用系统时间校对', { offsetMs });
    }
  } catch (error) {
    logger?.warn?.('读取系统时间校对失败', error.message);
  }
}

module.exports = { SETTING_KEY, MAX_OFFSET_MS, setOffset, getOffset, hostNow, loadOffset };
