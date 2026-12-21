import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import pluginReact from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import json from '@eslint/json';
import css from '@eslint/css';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  {
    // 全局忽略：构建产物、依赖、iconfont 生成文件（vendored）、含注释的 tsconfig（JSONC）
    ignores: [
      'dist/**',
      'node_modules/**',
      'src/assets/iconfont/**',
      'tsconfig.app.json',
      'tsconfig.node.json',
      'package-lock.json'
    ]
  },
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    plugins: { js },
    extends: ['js/recommended'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node
      }
    }
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: config.files ?? ['**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}']
  })),
  {
    // JS / TS 企业级通用协同红线
    files: ['**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    rules: {
      'no-console': 'warn',
      'no-debugger': 'warn',
      'no-var': 'error',
      'prefer-const': 'error',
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
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports'
        }
      ],
      '@typescript-eslint/no-explicit-any': 'error'
    }
  },
  {
    // React 插件规则仅作用于 JSX/TSX（防止污染 JSON/CSS 语言解析器）
    ...pluginReact.configs.flat.recommended,
    files: ['**/*.{jsx,tsx}']
  },
  {
    // React + React Hooks 规则
    files: ['**/*.{jsx,tsx,ts}'],
    plugins: {
      'react-hooks': reactHooks
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn'
    }
  },
  {
    files: ['**/*.{jsx,tsx}'],
    rules: {
      'react/react-in-jsx-scope': 'off'
    },
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  { files: ['**/*.json'], plugins: { json }, language: 'json/json', extends: ['json/recommended'] },
  { files: ['**/*.css'], plugins: { css }, language: 'css/css', extends: ['css/recommended'] },
  {
    ...prettierRecommended,
    files: ['**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}']
  }
]);
