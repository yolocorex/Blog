/*
 * @Author: yolo
 * @Date: 2025-09-08 15:52:04
 * @LastEditors: yolo
 * @LastEditTime: 2026-12-19 22:20:00
 * @FilePath: /web/src/api/http/cancel.ts
 * @Description: 请求去重与路由切换自动取消管理器（修复 Map 内存泄漏与 FormData 误取消）
 */

import type { AxiosRequestConfig } from 'axios';

let formDataSeq = 0;

class CancelRequest {
  /** 同页面同指纹防重 Map：请求结束时由 removePreviousRequest 精准清理防内存泄漏 */
  private currentRouteRequests = new Map<string, AbortController>();
  /** 路由切换待取消请求 Map */
  private routeChangeRequests = new Map<string, AbortController>();

  /**
   * 将可随路由切换取消的请求注册进集合
   *
   * @param autoCancelRequests 路由切换时是否自动取消
   * @param key 唯一请求序号键
   * @param controller AbortController 实例
   */
  addCurrentRequest(autoCancelRequests: boolean, key: string, controller: AbortController): void {
    if (autoCancelRequests) {
      this.routeChangeRequests.set(key, controller);
    }
  }

  /**
   * 请求完成后从路由取消集合中移除
   *
   * @param key 唯一请求序号键
   */
  removeCurrentRequest(key: string): void {
    this.routeChangeRequests.delete(key);
  }

  /**
   * 请求完成后精准释放防重 Map 中的条目（仅当仍指向当前 controller 时删除，避免误删新请求）
   *
   * @param key 请求指纹键
   * @param controller 当前请求对应的 AbortController
   */
  removePreviousRequest(key: string, controller: AbortController): void {
    if (this.currentRouteRequests.get(key) === controller) {
      this.currentRouteRequests.delete(key);
    }
  }

  /**
   * 生成确定性请求指纹 key（FormData 跳过序列化以避免不同文件上传互相误取消）
   *
   * @param config Axios 请求配置
   * @returns 请求指纹键
   */
  getRequestKey(config: AxiosRequestConfig): string {
    const { method, url, params, data } = config;
    let tailStr = '';
    if (params) {
      tailStr += JSON.stringify(params);
    }
    if (data instanceof FormData) {
      tailStr += `__formdata_${++formDataSeq}`;
    } else if (data !== undefined) {
      tailStr += JSON.stringify(data);
    }
    return `${method}-${url}${tailStr ? `-${tailStr}` : ''}`;
  }

  /**
   * 同指纹重复请求自动中止前一个未完成请求
   *
   * @param key 请求指纹键
   * @param controller 新请求的 AbortController
   */
  cancelPreviousRequest(key: string, controller: AbortController): void {
    const existing = this.currentRouteRequests.get(key);
    if (existing) {
      existing.abort();
      this.currentRouteRequests.delete(key);
    }
    this.currentRouteRequests.set(key, controller);
  }

  /**
   * 路由切换时取消上一页面所有处于 pending 状态的请求
   */
  cancelPendingRequests(): void {
    this.routeChangeRequests.forEach((controller) => controller.abort());
    this.routeChangeRequests.clear();
  }

  /**
   * 退出登录或会话失效时，取消全部在途请求（含防重 Map 与路由 Map）
   */
  cancelAllRequests(): void {
    this.routeChangeRequests.forEach((controller) => controller.abort());
    this.routeChangeRequests.clear();
    this.currentRouteRequests.forEach((controller) => controller.abort());
    this.currentRouteRequests.clear();
  }
}

export const cancelRequest = new CancelRequest();
