/**
 * @fileoverview 站内 API 接口文档与 OpenAPI 3.0.3 导出控制器（严格仅限 `super_admin` 访问）
 */
import { Controller, Get, Query, Res } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { ResponseMessage, Roles, SkipEnvelope } from '../../common/decorators';
import { apiCatalog } from './catalog';
import { buildOpenApiSpec, filterApiCatalog } from './openapi-builder';

export class QueryApiCatalogDto {
  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsString()
  method?: string;

  @IsOptional()
  @IsString()
  module?: string;

  @IsOptional()
  @IsString()
  authLevel?: string;

  @IsOptional()
  @IsString()
  auditLogged?: string;

  @IsOptional()
  @IsString()
  rateLimited?: string;
}

@Controller('admin/api-docs')
@Roles('super_admin')
export class ApiDocsController {
  @Get()
  @ResponseMessage('获取 API 文档成功')
  public getCatalog(@Query() query: QueryApiCatalogDto) {
    const items = filterApiCatalog(apiCatalog, query);
    const moduleMap = new Map<string, { code: string; label: string; count: number }>();

    for (const item of apiCatalog) {
      let entry = moduleMap.get(item.module);
      if (!entry) {
        entry = { code: item.module, label: item.moduleLabel, count: 0 };
        moduleMap.set(item.module, entry);
      }
      entry.count += 1;
    }

    return {
      total: apiCatalog.length,
      filteredTotal: items.length,
      modules: Array.from(moduleMap.values()),
      items
    };
  }

  @Get('openapi')
  @SkipEnvelope()
  public exportOpenApi(@Res() res: Response): void {
    const spec = buildOpenApiSpec(apiCatalog);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="yolo-blog-openapi.json"');
    res.send(JSON.stringify(spec, null, 2));
  }
}
