/*
 * @Description: Markdown 代码块渲染组件（按需 core 高亮、行号、长代码折叠与一键复制，杜绝原地修改 memo 数组）
 */

import { memo, useMemo, useState } from 'react';
import { message } from 'antd';
import { CopyOutlined } from '@ant-design/icons';
import { highlightCode } from '@/utils/hljs';

interface CodeBlockProps {
  language: string;
  value: string;
}

const CodeBlock = ({ language, value }: CodeBlockProps) => {
  const [expanded, setExpanded] = useState(false);

  const linesToRender = useMemo(() => {
    const highlighted = highlightCode(value, language).split('\n');
    // 不可变剔除末尾多余空行，避免每次渲染原地 pop() 破坏缓存
    if (highlighted.length > 1 && highlighted[highlighted.length - 1] === '') {
      return highlighted.slice(0, -1);
    }
    return highlighted;
  }, [value, language]);

  const isLong = linesToRender.length > 10;

  const handleCopy = () => {
    navigator.clipboard.writeText(value).then(
      () => message.success('代码已复制', 1),
      () => message.error('复制失败', 1)
    );
  };

  return (
    <pre
      className={`mac-style with-line-number ${isLong ? (expanded ? 'expanded' : 'collapsed') : ''}`}
      onClick={() => {
        if (isLong && !expanded) setExpanded(true);
      }}
    >
      <div className="language-label">{language?.toLowerCase()}</div>

      <button
        className="copy-button"
        onClick={(e) => {
          e.stopPropagation();
          handleCopy();
        }}
        type="button"
        aria-label="复制代码"
      >
        <CopyOutlined />
      </button>

      <code className={`hljs language-${language}`}>
        {linesToRender.map((line, idx) => (
          <div key={idx} className="code-line">
            <span className="line-number">{idx + 1}</span>
            <span className="line-content" dangerouslySetInnerHTML={{ __html: line || '\u200B' }} />
          </div>
        ))}
      </code>

      {isLong && (
        <button
          className="toggle-btn"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((prev) => !prev);
          }}
          type="button"
        >
          {expanded ? '收起代码' : `展开代码 (${linesToRender.length} 行)`}
        </button>
      )}
    </pre>
  );
};

export default memo(CodeBlock);
