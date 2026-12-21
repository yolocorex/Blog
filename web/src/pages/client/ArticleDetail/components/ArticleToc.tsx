/*
 * @Description: 文章大纲抽屉组件
 */

import { memo } from 'react';
import { Anchor } from 'antd';
import SidebarDrawer from '@/components/SidebarDrawer';
import type { TocItem } from '../types';

interface ArticleTocProps {
  open: boolean;
  tocTree: TocItem[];
  onClose: () => void;
}

const ArticleToc = ({ open, tocTree, onClose }: ArticleTocProps) => {
  return (
    <SidebarDrawer placement="right" open={open} handleClose={onClose}>
      <div className="article-outline-drawer">
        <div className="drawer-header">大纲</div>
        <div className="drawer-main">
          <Anchor affix={false} items={tocTree} />
        </div>
      </div>
    </SidebarDrawer>
  );
};

export default memo(ArticleToc);
