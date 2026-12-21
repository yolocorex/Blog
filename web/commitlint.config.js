export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // 明确团队允许的提交类型
    'type-enum': [
      2,
      'always',
      [
        'feat', // 新功能
        'fix', // Bug 修复
        'docs', // 仅文档变更
        'style', // 格式调整（不影响代码运行）
        'refactor', // 重构（非新功能非修复）
        'perf', // 性能优化
        'test', // 新增或修改测试
        'build', // 构建系统或外部依赖变更
        'ci', // CI/CD 配置变更
        'chore', // 日常杂项/工具脚本变更
        'revert' // 回滚历史提交
      ]
    ],
    'type-case': [2, 'always', 'lower-case'],
    'type-empty': [2, 'never'],
    'subject-empty': [2, 'never'],
    // 关闭 subject-case 限制，兼容中英混排技术名词（如 AccessToken / ReactRouter）
    'subject-case': [0],
    'subject-full-stop': [2, 'never', '.'],
    'header-max-length': [2, 'always', 100],
    'body-max-line-length': [0]
  }
};
