import { AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it } from 'vitest';
import { cacheRequest } from '@/api/http/cache';
import { cancelRequest } from '@/api/http/cancel';

describe('HTTP cache & cancel utilities', () => {
  beforeEach(() => {
    cacheRequest.clearAllCache();
    cancelRequest.cancelAllRequests();
  });

  it('assigns unique keys for FormData uploads and prevents mutual cancellation', () => {
    const fd1 = new FormData();
    fd1.append('file', 'a');
    const fd2 = new FormData();
    fd2.append('file', 'b');

    const key1 = cancelRequest.getRequestKey({ method: 'post', url: '/articles', data: fd1 });
    const key2 = cancelRequest.getRequestKey({ method: 'post', url: '/articles', data: fd2 });
    expect(key1).not.toBe(key2);

    const c1 = new AbortController();
    const c2 = new AbortController();
    cancelRequest.cancelPreviousRequest(key1, c1);
    cancelRequest.cancelPreviousRequest(key2, c2);
    expect(c1.signal.aborted).toBe(false);
    expect(c2.signal.aborted).toBe(false);
  });

  it('aborts duplicate in-flight requests and cancels route-scoped requests cleanly', () => {
    const dupKey = cancelRequest.getRequestKey({
      method: 'get',
      url: '/articles',
      params: { pageNum: 1 }
    });
    const first = new AbortController();
    const second = new AbortController();

    cancelRequest.cancelPreviousRequest(dupKey, first);
    cancelRequest.cancelPreviousRequest(dupKey, second);
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);

    cancelRequest.removePreviousRequest(dupKey, second);

    const routeCtrl = new AbortController();
    cancelRequest.addCurrentRequest(true, 'req-1', routeCtrl);
    cancelRequest.cancelPendingRequests();
    expect(routeCtrl.signal.aborted).toBe(true);
  });

  it('stores and clears memory HTTP cache cleanly on logout', () => {
    const headers = new AxiosHeaders({ etag: 'W/"abc"' });
    cacheRequest.applyLocalCache(
      'get-/articles',
      { strategy: 'memoryHttpCache', ttl: 60000 },
      headers,
      { list: [1, 2] }
    );

    const cached = cacheRequest.applyRemoteCache<{ list: number[] }>(
      'get-/articles',
      'memoryHttpCache',
      60000
    );
    expect(cached).toEqual({ list: [1, 2] });

    cacheRequest.clearAllCache();
    const afterClear = cacheRequest.applyRemoteCache<{ list: number[] }>(
      'get-/articles',
      'memoryHttpCache',
      60000
    );
    expect(afterClear).toBeUndefined();
  });
});
