/**
 * @fileoverview 文章阅读、游标分页、后台管理、Markdown 导入导出与审核流请求 DTO 定义
 */
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  Matches,
  ValidateIf
} from 'class-validator';
import {
  IsCompactDateRange,
  IsOptionalFilterId,
  IsSnowflakeId,
  PaginationQueryDto
} from '../../../common/dto/common.dto';
import type { EntityId } from '../../../common/types';

function transformOptionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === '1' || value === 1) return true;
  if (value === 'false' || value === '0' || value === 0) return false;
  return value as boolean;
}

function transformTagIdsArray(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim());
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map((item) => String(item).trim());
    } catch {
      return value;
    }
  }
  return value;
}

/** 热门文章榜分页查询 DTO */
export class GetHotArticlesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNum?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number = 5;
}

/** 前台公开文章/收藏夹游标滚动查询 DTO */
export class LoadMoreArticlesQueryDto {
  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsOptionalFilterId({ allowCommaSeparated: true })
  tagId?: string;

  @IsOptional()
  @IsOptionalFilterId()
  categoryId?: string;

  @IsOptional()
  @IsIn(['new', 'hot'])
  sort?: 'new' | 'hot' = 'new';

  @IsOptional()
  @IsOptionalFilterId()
  lastId?: string;

  @IsOptional()
  @IsString()
  lastSortValue?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;
}

/** 后台文章列表多维筛选与分页查询 DTO */
export class AdminListArticlesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsOptionalFilterId()
  tagId?: string;

  @IsOptional()
  @IsOptionalFilterId()
  categoryId?: string;

  @IsOptional()
  @IsIn(['new', 'hot'])
  sort?: 'new' | 'hot' = 'new';

  @IsOptional()
  @IsCompactDateRange('publishTimeRange')
  publishTimeRange?: string;

  @IsOptional()
  @IsString()
  author?: string;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1, 2, 3, 4])
  status?: number;

  @IsOptional()
  @Transform(({ value }) => transformOptionalBoolean(value))
  @IsBoolean()
  isTop?: boolean;
}

/** 导入 Markdown 文件创建文章 DTO */
export class ImportArticleDto {
  @IsString({ message: '文章标题不能为空' })
  @Matches(/^.{4,50}$/, { message: '文章标题长度应在4-50个字符之间' })
  title!: string;

  @IsString({ message: '文章摘要不能为空' })
  @Matches(/^.{16,150}$/, { message: '文章摘要长度应在16-150个字符之间' })
  summary!: string;

  @IsSnowflakeId({ message: 'categoryId 必须是合法的雪花 ID' })
  categoryId!: EntityId;

  @Transform(({ value }) => transformTagIdsArray(value))
  @IsArray({ message: 'tagIds 必须是数组' })
  @ArrayMinSize(1, { message: 'tagIds 至少包含一个元素' })
  @ArrayMaxSize(5, { message: 'tagIds 最多选择 5 个标签' })
  @IsSnowflakeId({ each: true, message: 'tagIds 中包含非法的雪花 ID' })
  tagIds!: EntityId[];

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1, 2, 3, 4])
  status?: number;

  @IsOptional()
  @Transform(({ value }) => transformOptionalBoolean(value))
  @IsBoolean()
  isTop?: boolean;
}

/** 在线编辑器发布/保存文章 DTO */
export class CreateArticleDto extends ImportArticleDto {
  @IsString({ message: '文章内容不能为空' })
  @IsNotEmpty({ message: '文章内容不能为空' })
  content!: string;
}

/** 编辑更新文章 DTO */
export class UpdateArticleDto extends ImportArticleDto {
  @IsOptional()
  @IsString()
  content?: string;
}

/** 文章导出查询参数 DTO */
export class ExportArticlesQueryDto {
  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @IsString()
  @Matches(/^[1-9]\d{0,19}(,[1-9]\d{0,19})*$/, {
    message: 'ids 必须是逗号分隔的合法 ID 字符串'
  })
  ids?: string;
}

/** 超级管理员审核文章请求体 DTO（驳回时强制要求填写不少于 2 字原因） */
export class ReviewArticleDto {
  @IsIn(['approve', 'reject'], { message: '审核动作仅支持 approve 或 reject' })
  action!: 'approve' | 'reject';

  @ValidateIf((o: ReviewArticleDto) => o.action === 'reject')
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '驳回文章时必须填写驳回原因' })
  @MinLength(2, { message: '驳回原因至少 2 个字符' })
  @MaxLength(500, { message: '审核备注最多 500 个字符' })
  remark?: string;
}
