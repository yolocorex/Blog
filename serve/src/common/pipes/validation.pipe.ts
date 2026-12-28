/**
 * @fileoverview 全局 DTO 参数校验管道工厂（将 class-validator 校验错误统一收敛为 40000 AppError）
 */
import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { AppError } from '../errors/app.error';

/**
 * 递归拍平嵌套 DTO 的 class-validator 约束错误文案
 */
export function flattenValidationErrors(errors: ValidationError[]): string[] {
  const messages: string[] = [];

  for (const error of errors) {
    if (error.constraints) {
      messages.push(...Object.values(error.constraints));
    }
    if (error.children && error.children.length > 0) {
      messages.push(...flattenValidationErrors(error.children));
    }
  }

  return messages;
}

/**
 * 创建企业级全局 ValidationPipe：
 * - 自动执行类型转换（如 Query 数字字符串 -> number）
 * - 自动剥离 DTO 未声明的多余字段（whitelist: true，阻断 Mass Assignment 参数污染漏洞）
 * - 校验失败直接抛出 `AppError.badRequest`（正交错误码 `40000`）
 */
export function createAppValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidUnknownValues: false,
    stopAtFirstError: false,
    exceptionFactory: (errors: ValidationError[]) => {
      const messages = flattenValidationErrors(errors);
      const summary = messages.length > 0 ? messages.join('；') : '请求参数校验未通过';
      return AppError.badRequest(summary);
    }
  });
}
