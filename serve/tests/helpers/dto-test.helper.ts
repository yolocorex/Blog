/**
 * @fileoverview 单元测试 DTO 校验辅助函数（基于 class-transformer + class-validator 同步执行白名单校验）
 */
import 'reflect-metadata';
import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validateSync, type ValidationError } from 'class-validator';

export interface DtoValidationCheckResult<T> {
  readonly value: T;
  readonly errors: ValidationError[];
  readonly hasError: boolean;
}

export function validateDto<T extends object>(
  cls: ClassConstructor<T>,
  plain: Record<string, unknown>,
  options: { forbidNonWhitelisted?: boolean } = {}
): DtoValidationCheckResult<T> {
  const instance = plainToInstance(cls, plain);
  const errors = validateSync(instance, {
    whitelist: true,
    forbidNonWhitelisted: Boolean(options.forbidNonWhitelisted)
  });
  return {
    value: instance,
    errors,
    hasError: errors.length > 0
  };
}
