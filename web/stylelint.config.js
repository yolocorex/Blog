// stylelint.config.js
export default {
  extends: [
    'stylelint-config-standard', // CSS 标准配置
    'stylelint-config-standard-scss', // SCSS 标准配置
    'stylelint-config-recess-order', // CSS 属性排序配置
    'stylelint-prettier/recommended'
  ],
  plugins: [
    'stylelint-order', // 控制属性顺序
    'stylelint-prettier',
    'stylelint-scss'
  ],
  rules: {
    // 禁止使用未知的 @ 规则
    'at-rule-no-unknown': [
      true,
      {
        ignoreAtRules: [
          'tailwind',
          'apply',
          'variants',
          'responsive',
          'screen',
          'function',
          'if',
          'else',
          'each',
          'include',
          'mixin',
          'use',
          'forward',
          'return',
          'debug'
        ]
      }
    ],
    'scss/at-rule-no-unknown': [
      true,
      {
        ignoreAtRules: ['tailwind', 'apply', 'variants', 'responsive', 'screen']
      }
    ],
    // 禁用空文件警告
    'no-empty-source': null,
    // 检查选择器优先级是否从高到低
    'no-descending-specificity': null,
    // 检查 grid-template-areas 的合法性
    'named-grid-areas-no-invalid': null,
    // 禁止使用未知单位（放行 rpx）
    'unit-no-unknown': [true, { ignoreUnits: ['rpx'] }],
    // 允许带浏览器前缀的属性
    'property-no-vendor-prefix': null,

    // 控制块内样式书写顺序
    // 1. $dollar-variables → 2. custom-properties → 3. at-rules → 4. declarations → 5. @supports → 6. @media → 7. rules
    'order/order': [
      [
        'dollar-variables',
        'custom-properties',
        'at-rules',
        'declarations',
        { type: 'at-rule', name: 'supports' },
        { type: 'at-rule', name: 'media' },
        'rules'
      ],
      { severity: 'warning' }
    ],

    'rule-empty-line-before': [
      'always',
      {
        except: ['first-nested'],
        ignore: ['after-comment']
      }
    ],

    // 限制样式嵌套深度，避免产生过深选择器链
    'max-nesting-depth': [
      4,
      {
        ignore: ['blockless-at-rules', 'pseudo-classes']
      }
    ],

    // 命名规范
    'selector-class-pattern': '^[a-z][a-zA-Z0-9_-]+$', // 小驼峰或 kebab-case
    'selector-max-id': 0,
    'selector-max-type': null,

    // SCSS 特有
    'scss/dollar-variable-pattern': '^([a-z][a-zA-Z0-9]+|[a-z]+(-[a-z]+)*)$',
    'scss/percent-placeholder-pattern': '^([a-z][a-zA-Z0-9]+|[a-z]+(-[a-z]+)*)$'
  },
  ignoreFiles: [
    '**/*.js',
    '**/*.jsx',
    '**/*.tsx',
    '**/*.ts',
    '**/*.json',
    '**/*.md',
    '**/*.yaml',
    'dist/**',
    'node_modules/**',
    'src/assets/iconfont/**'
  ]
};
