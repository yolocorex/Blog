import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettierRecommended from 'eslint-plugin-prettier/recommended';

/**
 * 后端企业级 ESLint 9 Flat Config（与前端 web/eslint.config.js 版本与核心协同红线对齐）
 *
 * 多人协同自动化守护规则：
 * 1. 严禁裸 any（@typescript-eslint/no-explicit-any: error），外部未知输入统一用 unknown + 类型收窄
 * 2. 强制纯类型使用 import type（consistent-type-imports），保留 NestJS DI 构造器类的值导入
 * 3. 业务代码 src/** 严禁 console.*（必须走带 requestId 与敏感字段脱敏的 AppLoggerService）
 * 4. 单向分层边界（no-restricted-imports）：
 *    - Controller 严禁直接导入 typeorm 或 database/entities（防止绕过 Service 直查数据库）
 *    - common / config / database 严禁反向依赖 modules / infra / realtime
 */
export default [
  {
    ignores: [
      'dist/**',
      '.temp/**',
      'node_modules/**',
      'coverage/**',
      'migrations/**',
      'package-lock.json'
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,mts,cts}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      },
      globals: {
        ...globals.node
      }
    },
    rules: {
      'no-var': 'error',
      'prefer-const': 'error',
      'no-debugger': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true
        }
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports',
          disallowTypeAnnotations: false
        }
      ]
    }
  },
  {
    // 生产源码严禁直接调用 console.*，统一使用结构化脱敏日志服务
    files: ['src/**/*.ts'],
    rules: {
      'no-console': 'error'
    }
  },
  {
    // 运维脚本与单测允许必要的控制台输出
    files: ['scripts/**/*.ts', 'tests/**/*.ts'],
    rules: {
      'no-console': 'off'
    }
  },
  {
    // 架构护栏 1：Controller 层严禁绕过 Service 直接操作 TypeORM 或 Entity
    files: ['src/modules/**/*.controller.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'typeorm',
              message:
                'Controller 层禁止直接导入 typeorm，请将数据库查询与事务封装在同模块的 Service 中。'
            }
          ],
          patterns: [
            {
              group: ['**/database/entities*', '**/database/entities/**'],
              message: 'Controller 层禁止直接导入 Entity，请通过 Service 层 DTO/VO 交互。'
            }
          ]
        }
      ]
    }
  },
  {
    // 架构护栏 2：底层 common / config / database 严禁反向导入上层业务模块
    files: ['src/common/**/*.ts', 'src/config/**/*.ts', 'src/database/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/modules/**', '**/realtime/**', '**/infra/**'],
              message:
                '底层基座（common/config/database）禁止反向依赖业务模块、infra 或 realtime 网关。'
            }
          ]
        }
      ]
    }
  },
  prettierRecommended
];
