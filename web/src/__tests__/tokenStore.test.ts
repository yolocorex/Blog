import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAccessToken,
  getAccessToken,
  hasAccessToken,
  setAccessToken
} from '@/api/http/tokenStore';

describe('tokenStore (Zero-Storage Memory Token)', () => {
  beforeEach(() => {
    clearAccessToken();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('stores AccessToken strictly in memory with zero Web Storage persistence', () => {
    expect(hasAccessToken()).toBe(false);
    expect(getAccessToken()).toBeNull();

    setAccessToken('jwt.memory.token');
    expect(hasAccessToken()).toBe(true);
    expect(getAccessToken()).toBe('jwt.memory.token');

    // 核心安全不变量：绝不写入 localStorage 或 sessionStorage
    expect(localStorage.getItem('token')).toBeNull();
    expect(sessionStorage.getItem('token')).toBeNull();
    expect(localStorage.length).toBe(0);

    clearAccessToken();
    expect(hasAccessToken()).toBe(false);
    expect(getAccessToken()).toBeNull();
  });
});
