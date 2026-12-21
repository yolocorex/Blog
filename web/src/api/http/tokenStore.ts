/*
 * @Description: AccessToken 纯内存存储模块（严禁落盘 localStorage / sessionStorage，阻断 XSS 凭据窃取）
 */

let inMemoryAccessToken: string | null = null;

/**
 * 读取当前驻留在内存中的短效 AccessToken
 *
 * @returns AccessToken 字符串，未登录或已清空时返回 null
 */
export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

/**
 * 将新签发或轮换后的短效 AccessToken 写入内存
 *
 * @param token AccessToken 字符串（传空字符串或 null 将清空）
 */
export function setAccessToken(token: string | null | undefined): void {
  const normalized = typeof token === 'string' ? token.trim() : '';
  inMemoryAccessToken = normalized || null;
}

/**
 * 立即清空内存中的 AccessToken
 */
export function clearAccessToken(): void {
  inMemoryAccessToken = null;
}

/**
 * 判断当前内存是否存在有效的 AccessToken
 *
 * @returns 存在非空 Token 返回 true
 */
export function hasAccessToken(): boolean {
  return inMemoryAccessToken !== null;
}
