const js = require('@eslint/js');
const globals = require('globals');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

module.exports = [
  {
    ignores: [
      'node_modules/**',
      'coverage/**',
      'migrations/**',
      // Phase 7 单独重构的休眠评论与通知模块，保持原样暂不纳入当前门禁
      'src/controller/comment.controller.js',
      'src/router/comment.router.js',
      'src/service/comment.service.js',
      'src/service/notification.service.js'
    ]
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...globals.node
      }
    },
    rules: {
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_'
        }
      ],
      'no-console': 'warn',
      'no-useless-escape': 'warn'
    }
  },
  eslintPluginPrettierRecommended
];
