/*
 * @Description: 超级管理员专属「全站外观配置」页面（集中管理全站主题色预设与实时预览，全站访客与用户生效）
 */

import { memo, useEffect, useState } from 'react';
import { Alert, Button, Card, Space, Tag, message } from 'antd';
import { BgColorsOutlined, CheckOutlined, ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import api from '@/api';
import { useTheme } from '@/hooks/useTheme';
import { THEME_ACCENT_LIST, THEME_ACCENTS, type ThemeAccent } from '@/theme';

const SiteSettings = () => {
  const { accent, resolvedTheme, setThemeAccent } = useTheme();
  const [selected, setSelected] = useState<ThemeAccent>(accent);
  const [savedAccent, setSavedAccent] = useState<ThemeAccent>(accent);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void api.userApi.getSiteConfig().then((res) => {
      if (res.data?.themeAccent) {
        setSelected(res.data.themeAccent);
        setSavedAccent(res.data.themeAccent);
      }
    });
  }, []);

  const handleSelectPreview = (next: ThemeAccent) => {
    setSelected(next);
    setThemeAccent(next);
  };

  const handleResetPreview = () => {
    setSelected(savedAccent);
    setThemeAccent(savedAccent);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.userApi.updateAdminSiteSettings({ themeAccent: selected });
      setSavedAccent(res.data.themeAccent);
      setThemeAccent(res.data.themeAccent);
      message.success(res.message || '全站主题色配置已保存并生效');
    } finally {
      setSaving(false);
    }
  };

  const currentMeta = THEME_ACCENTS[selected] || THEME_ACCENTS.pine;
  const activeHex = resolvedTheme === 'dark' ? currentMeta.dark : currentMeta.light;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 920 }}>
      <Alert
        type="info"
        showIcon
        message="全站外观配置（仅超级管理员可见与操作）"
        description="保存后的主题主色将持久化至服务端并通过应用初始化下发给全站访客与登录用户；点击下方色卡可先在本地实时预览效果，确认后再点击保存。"
      />

      <Card
        title={
          <Space>
            <BgColorsOutlined style={{ color: 'var(--yolo-accent)' }} />
            <span>全站主题主色预设</span>
          </Space>
        }
        extra={
          <Space>
            <Button
              icon={<ReloadOutlined />}
              disabled={selected === savedAccent}
              onClick={handleResetPreview}
            >
              还原已保存
            </Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={saving}
              onClick={() => void handleSave()}
            >
              保存并全站生效
            </Button>
          </Space>
        }
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 14
          }}
        >
          {THEME_ACCENT_LIST.map((item) => {
            const isSelected = item.key === selected;
            const isSaved = item.key === savedAccent;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelectPreview(item.key)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  padding: 16,
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderRadius: 14,
                  background: isSelected ? 'var(--yolo-accent-soft)' : 'var(--yolo-bg)',
                  border: isSelected
                    ? `2px solid ${item.swatch}`
                    : '1px solid var(--yolo-border-color)',
                  transition: 'border-color 0.18s ease, transform 0.18s ease'
                }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: item.swatch,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fff'
                    }}
                  >
                    {isSelected && <CheckOutlined style={{ fontSize: 13 }} />}
                  </span>
                  {isSaved && (
                    <Tag color="green" style={{ marginInlineEnd: 0 }}>
                      当前生效
                    </Tag>
                  )}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--yolo-text)' }}>
                    {item.label}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--yolo-text-secondary)',
                      fontVariantNumeric: 'tabular-nums',
                      marginTop: 2
                    }}
                  >
                    浅 {item.light} · 深 {item.dark}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      <Card title="组件实时效果预览">
        <Space wrap size={12}>
          <Button type="primary">主要操作按钮</Button>
          <Button type="primary" ghost>
            幽灵主色按钮
          </Button>
          <Button type="link">主色链接文本</Button>
          <Tag color={activeHex}>主色标签 ({currentMeta.label})</Tag>
        </Space>
      </Card>
    </div>
  );
};

export default memo(SiteSettings);
