/**
 * 简单的 SNTP 查询（不需要额外依赖）：依次尝试几个国内常用的时间服务器，返回网络时间相对本机时钟的偏差。
 * 学校内网连不上外网时全部超时，由调用方提示改用“按本机时间校准”。
 */
const dgram = require('dgram');
const { hostNow } = require('./clock');

const NTP_SERVERS = ['ntp.aliyun.com', 'ntp.tencent.com', 'cn.pool.ntp.org'];
const NTP_EPOCH_OFFSET = 2208988800; // 1900-01-01 到 1970-01-01 的秒数

function queryServer(host, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    const packet = Buffer.alloc(48);
    packet[0] = 0x1b; // LI=0, VN=3, Mode=3（客户端）
    let sentAt = 0;
    const timer = setTimeout(() => { socket.close(); reject(new Error('timeout')); }, timeoutMs);
    socket.once('error', error => { clearTimeout(timer); socket.close(); reject(error); });
    socket.once('message', msg => {
      const receivedAt = hostNow();
      clearTimeout(timer);
      socket.close();
      if (msg.length < 48) return reject(new Error('bad response'));
      const seconds = msg.readUInt32BE(40);
      const fraction = msg.readUInt32BE(44);
      if (!seconds) return reject(new Error('bad response'));
      const transmitMs = (seconds - NTP_EPOCH_OFFSET) * 1000 + Math.round((fraction / 2 ** 32) * 1000);
      // 服务器发出时间 + 单程延迟（往返的一半）≈ 收到时的网络时间
      const networkNow = transmitMs + (receivedAt - sentAt) / 2;
      resolve({ server: host, offsetMs: Math.round(networkNow - receivedAt), roundTripMs: receivedAt - sentAt });
    });
    sentAt = hostNow();
    socket.send(packet, 123, host, error => {
      if (error) { clearTimeout(timer); socket.close(); reject(error); }
    });
  });
}

async function queryNetworkTime(servers = NTP_SERVERS) {
  for (const host of servers) {
    try {
      return await queryServer(host);
    } catch {
      // 换下一个服务器
    }
  }
  return null;
}

module.exports = { queryNetworkTime, NTP_SERVERS };
