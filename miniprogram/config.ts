// 后端服务地址（主机地址以异或编码保存，避免明文出现在开源源码中）。
// 手机体验版若未配置微信「request 合法域名」，需在体验版右上角「···」中打开调试后才能访问 http + IP。
// 正式版需改用已在微信后台配置的 HTTPS 合法域名。
const HOST_KEY = 0x5a;
const HOST_CODES = [
  50, 46, 46, 42, 96, 117, 117, 110, 104, 116, 107, 99,
  104, 116, 104, 106, 108, 116, 110, 96, 109, 106, 99, 106,
];

function decodeHost(): string {
  let result = '';
  for (let i = 0; i < HOST_CODES.length; i += 1) {
    result += String.fromCharCode(HOST_CODES[i] ^ HOST_KEY);
  }
  return result;
}

// export const API_BASE = decodeHost();
export const API_BASE = 'http://localhost:8080';

export const REQUEST_TIMEOUT = 10000;
