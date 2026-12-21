/*
 * @Description: 后台企业级多标签页栏（点击切换、移入显关闭 icon、右键完整上下文菜单、原生拖拽排序）
 */

import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Button, Dropdown, type MenuProps } from 'antd';
import {
  ClearOutlined,
  CloseOutlined,
  ColumnWidthOutlined,
  DownOutlined,
  PushpinFilled,
  ReloadOutlined,
  VerticalLeftOutlined,
  VerticalRightOutlined
} from '@ant-design/icons';
import type { AdminTabItem } from './adminTabsUtils';

interface AdminTabsBarProps {
  tabs: AdminTabItem[];
  activeKey: string;
  iconMap: Record<string, JSX.Element>;
  onSelect: (key: string) => void;
  onRefresh: (key: string) => void;
  onClose: (key: string) => void;
  onCloseOthers: (key: string) => void;
  onCloseLeft: (key: string) => void;
  onCloseRight: (key: string) => void;
  onCloseAll: () => void;
  onReorder: (fromKey: string, toKey: string) => void;
}

const AdminTabsBar: React.FC<AdminTabsBarProps> = ({
  tabs,
  activeKey,
  iconMap,
  onSelect,
  onRefresh,
  onClose,
  onCloseOthers,
  onCloseLeft,
  onCloseRight,
  onCloseAll,
  onReorder
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  // 激活页签变化时自动平滑滚动至可视区域
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>('[data-active="true"]');
    activeEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }, [activeKey, tabs.length]);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    const container = scrollRef.current;
    if (!container) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      container.scrollLeft += e.deltaY;
    }
  }, []);

  const buildContextMenu = useCallback(
    (tab: AdminTabItem): MenuProps => {
      const idx = tabs.findIndex((t) => t.key === tab.key);
      const hasLeftClosable = tabs.slice(0, Math.max(0, idx)).some((t) => !t.affix);
      const hasRightClosable = tabs.slice(idx + 1).some((t) => !t.affix);
      const hasOtherClosable = tabs.some((t) => !t.affix && t.key !== tab.key);
      const hasAnyClosable = tabs.some((t) => !t.affix);

      return {
        items: [
          {
            key: 'refresh',
            icon: <ReloadOutlined />,
            label: '刷新页面',
            onClick: () => onRefresh(tab.key)
          },
          { type: 'divider' },
          {
            key: 'close',
            icon: <CloseOutlined />,
            label: '关闭页面',
            disabled: Boolean(tab.affix),
            onClick: () => onClose(tab.key)
          },
          {
            key: 'closeOthers',
            icon: <ColumnWidthOutlined />,
            label: '关闭其他标签',
            disabled: !hasOtherClosable,
            onClick: () => onCloseOthers(tab.key)
          },
          {
            key: 'closeLeft',
            icon: <VerticalRightOutlined />,
            label: '关闭左侧标签',
            disabled: !hasLeftClosable,
            onClick: () => onCloseLeft(tab.key)
          },
          {
            key: 'closeRight',
            icon: <VerticalLeftOutlined />,
            label: '关闭右侧标签',
            disabled: !hasRightClosable,
            onClick: () => onCloseRight(tab.key)
          },
          { type: 'divider' },
          {
            key: 'closeAll',
            icon: <ClearOutlined />,
            label: '关闭全部标签',
            danger: true,
            disabled: !hasAnyClosable,
            onClick: () => onCloseAll()
          }
        ]
      };
    },
    [tabs, onRefresh, onClose, onCloseOthers, onCloseLeft, onCloseRight, onCloseAll]
  );

  const activeTab = tabs.find((t) => t.key === activeKey) ?? tabs[0];

  return (
    <div className="admin-tabs-bar" role="tablist" aria-label="后台打开的页面标签">
      <div className="admin-tabs-scroll" ref={scrollRef} onWheel={handleWheel}>
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          const isDragging = draggingKey === tab.key;
          const isDragOver = dragOverKey === tab.key && draggingKey !== tab.key;
          const tabClass = [
            'admin-tab-item',
            isActive ? 'is-active' : '',
            tab.affix ? 'is-affix' : '',
            isDragging ? 'is-dragging' : '',
            isDragOver ? 'is-drag-over' : ''
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <Dropdown key={tab.key} menu={buildContextMenu(tab)} trigger={['contextMenu']}>
              <div
                role="tab"
                aria-selected={isActive}
                data-active={isActive ? 'true' : 'false'}
                className={tabClass}
                draggable={!tab.affix}
                onClick={() => onSelect(tab.key)}
                onDragStart={(e) => {
                  if (tab.affix) {
                    e.preventDefault();
                    return;
                  }
                  setDraggingKey(tab.key);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', tab.key);
                }}
                onDragOver={(e) => {
                  if (!draggingKey || draggingKey === tab.key) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverKey !== tab.key) setDragOverKey(tab.key);
                }}
                onDragLeave={() => {
                  if (dragOverKey === tab.key) setDragOverKey(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = draggingKey || e.dataTransfer.getData('text/plain');
                  setDraggingKey(null);
                  setDragOverKey(null);
                  if (from && from !== tab.key) {
                    onReorder(from, tab.key);
                  }
                }}
                onDragEnd={() => {
                  setDraggingKey(null);
                  setDragOverKey(null);
                }}
              >
                {tab.icon && iconMap[tab.icon] ? (
                  <span className="admin-tab-icon">{iconMap[tab.icon]}</span>
                ) : null}
                <span className="admin-tab-title">{tab.title}</span>

                {tab.affix ? (
                  <PushpinFilled className="admin-tab-pin" aria-hidden="true" />
                ) : (
                  <span
                    role="button"
                    aria-label={`关闭 ${tab.title}`}
                    className="admin-tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose(tab.key);
                    }}
                  >
                    <CloseOutlined />
                  </span>
                )}
              </div>
            </Dropdown>
          );
        })}
      </div>

      {activeTab && (
        <div className="admin-tabs-extra">
          <Button
            type="text"
            size="small"
            icon={<ReloadOutlined />}
            title="刷新当前页"
            aria-label="刷新当前页"
            onClick={() => onRefresh(activeTab.key)}
          />
          <Dropdown menu={buildContextMenu(activeTab)} placement="bottomRight" trigger={['click']}>
            <Button
              type="text"
              size="small"
              icon={<DownOutlined />}
              aria-label="标签页快捷操作菜单"
            />
          </Dropdown>
        </div>
      )}
    </div>
  );
};

export default memo(AdminTabsBar);
