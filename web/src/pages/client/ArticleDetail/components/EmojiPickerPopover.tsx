/*
 * @Description: 轻量零依赖分类表情选择器（支持常用 / 情绪 / 技术与符号，适配浅/暗双主题）
 */

import { memo, useState } from 'react';
import { Popover, Segmented } from 'antd';
import { SmileOutlined } from '@ant-design/icons';

type EmojiCategory = 'common' | 'emotion' | 'tech';

const EMOJI_GROUPS: Record<EmojiCategory, string[]> = {
  common: [
    '😀',
    '😄',
    '😁',
    '😆',
    '😂',
    '🤣',
    '😊',
    '😉',
    '😍',
    '🥳',
    '😎',
    '🤔',
    '🫡',
    '👍',
    '👏',
    '🙌',
    '🔥',
    '✨',
    '🎉',
    '💯',
    '❤️',
    '🙏',
    '🤝',
    '💪'
  ],
  emotion: [
    '😅',
    '🥲',
    '😌',
    '😮',
    '😲',
    '😳',
    '🥺',
    '😭',
    '😤',
    '🤯',
    '😴',
    '🤓',
    '🧐',
    '🤨',
    '😏',
    '😬',
    '🫠',
    '🫣',
    '🤭',
    '🤫',
    '🤗',
    '🫶',
    '👌',
    '✌️'
  ],
  tech: [
    '💻',
    '⌨️',
    '🖥️',
    '🚀',
    '⚡',
    '🐛',
    '🔧',
    '🛠️',
    '📦',
    '📚',
    '📝',
    '💡',
    '🔍',
    '🎯',
    '📌',
    '✅',
    '❌',
    '⚠️',
    '☕',
    '🍵',
    '🌟',
    '🏆',
    '🎵',
    '🌈'
  ]
};

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  buttonClassName?: string;
}

const EmojiPickerPopover = ({ onSelect, buttonClassName }: EmojiPickerPopoverProps) => {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<EmojiCategory>('common');

  const content = (
    <div style={{ width: 276 }}>
      <Segmented<EmojiCategory>
        size="small"
        block
        value={category}
        onChange={setCategory}
        options={[
          { label: '常用', value: 'common' },
          { label: '情绪', value: 'emotion' },
          { label: '技术', value: 'tech' }
        ]}
        style={{ marginBottom: 10 }}
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(8, 1fr)',
          gap: 4
        }}
      >
        {EMOJI_GROUPS[category].map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              onSelect(emoji);
              setOpen(false);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: 30,
              fontSize: 18,
              background: 'transparent',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer'
            }}
            aria-label={`插入表情 ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="topLeft"
      destroyOnHidden
    >
      <button type="button" className={buttonClassName} title="插入表情" aria-label="插入表情">
        <SmileOutlined />
        <span>表情</span>
      </button>
    </Popover>
  );
};

export default memo(EmojiPickerPopover);
