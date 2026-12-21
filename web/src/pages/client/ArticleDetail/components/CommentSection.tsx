/*
 * @Description: B 站风格企业级文章评论区（默认 2 条楼中楼预览 + 共 N 条回复点击查看 + 紧凑内联分页 + 收起平滑回锚 + 长评折叠 + 局部增量插入 + 乐观点赞）
 */

import { forwardRef, memo, useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ClipboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Avatar,
  Button,
  Empty,
  Image,
  Input,
  Pagination,
  Popconfirm,
  Segmented,
  Skeleton,
  Spin,
  Tag,
  message
} from 'antd';
import {
  CloseCircleFilled,
  DeleteOutlined,
  DownOutlined,
  LikeFilled,
  LikeOutlined,
  LoadingOutlined,
  MailOutlined,
  MessageOutlined,
  PictureOutlined,
  PushpinFilled,
  PushpinOutlined,
  UpOutlined,
  UserOutlined
} from '@ant-design/icons';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import dayjs from 'dayjs';
import api from '@/api';
import type { CommentItem } from '@/api/services/comment';
import type { EntityId } from '@/types/app/common';
import { useAppSelector } from '@/store/hooks';
import UserProfilePopover from '@/components/UserProfilePopover';
import EmojiPickerPopover from './EmojiPickerPopover';
import MentionPickerPopover from './MentionPickerPopover';
import styles from './CommentSection.module.scss';

function renderTextWithMentions(text: string) {
  if (!text) return null;
  const parts = text.split(/(@[\u4e00-\u9fa5a-zA-Z0-9_-]{2,20})/g);
  return parts.map((part, idx) =>
    /^@[\u4e00-\u9fa5a-zA-Z0-9_-]{2,20}$/.test(part) ? (
      <span key={idx} className={styles.mentionToken}>
        {part}
      </span>
    ) : (
      part
    )
  );
}

const { TextArea } = Input;
const ROOT_PAGE_SIZE = 10;
const REPLY_PAGE_SIZE = 10;
const LONG_COMMENT_CHARS = 180;
const LONG_COMMENT_LINES = 4;
const MAX_COMMENT_IMAGES = 3;
const MAX_COMMENT_IMAGE_MB = 3;
const ALLOWED_COMMENT_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
];

async function uploadSingleCommentImage(file: File): Promise<string | null> {
  if (file.type && !ALLOWED_COMMENT_IMAGE_TYPES.includes(file.type.toLowerCase())) {
    message.warning('评论图片仅支持 PNG / JPG / WEBP / GIF 格式');
    return null;
  }
  if (file.size > MAX_COMMENT_IMAGE_MB * 1024 * 1024) {
    message.warning(`评论图片大小不能超过 ${MAX_COMMENT_IMAGE_MB}MB`);
    return null;
  }
  const res = await api.commentApi.uploadCommentImage(file);
  return res.data?.url || null;
}

interface CommentSectionProps {
  articleId: EntityId;
  articleAuthorId: EntityId | null;
  commentCount: number;
  currentUserId: string | null;
  currentUserAvatar: string;
  onCommentCountChange?: (nextCount: number) => void;
}

interface SubState {
  expanded: boolean;
  loading: boolean;
  list: CommentItem[];
  total: number;
  pageNum: number;
}

interface ReplyTarget {
  rootCommentId: EntityId;
  parentId: EntityId;
  replyToUserId: EntityId | null;
  replyToUsername: string;
}

function isLongContent(content: string): boolean {
  if (!content) return false;
  return content.length > LONG_COMMENT_CHARS || content.split('\n').length > LONG_COMMENT_LINES;
}

interface CommentComposerProps {
  currentUserId: string | null;
  currentUserAvatar: string;
  onSubmitRoot: (payload: { content: string; images: string[] }) => Promise<boolean>;
}

/** 独立记忆化主评论输入区：支持表情选择、多图上传（≤3MB，最多3张）与粘贴截图直传 */
const CommentComposer = memo(
  forwardRef<TextAreaRef, CommentComposerProps>(
    ({ currentUserId, currentUserAvatar, onSubmitRoot }, ref) => {
      const [content, setContent] = useState('');
      const [images, setImages] = useState<string[]>([]);
      const [uploading, setUploading] = useState(false);
      const [submitting, setSubmitting] = useState(false);
      const fileInputRef = useRef<HTMLInputElement>(null);

      const handleUploadFiles = async (fileList: File[]) => {
        if (!currentUserId) {
          document.getElementById('auth-button')?.click();
          return;
        }
        const remain = MAX_COMMENT_IMAGES - images.length;
        if (remain <= 0) {
          message.warning(`单条评论最多上传 ${MAX_COMMENT_IMAGES} 张图片`);
          return;
        }
        const picked = fileList.slice(0, remain);
        setUploading(true);
        try {
          const uploadedUrls: string[] = [];
          for (const file of picked) {
            const url = await uploadSingleCommentImage(file);
            if (url) uploadedUrls.push(url);
          }
          if (uploadedUrls.length > 0) {
            setImages((prev) => [...prev, ...uploadedUrls].slice(0, MAX_COMMENT_IMAGES));
          }
        } finally {
          setUploading(false);
        }
      };

      const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (files.length > 0) {
          void handleUploadFiles(files);
        }
      };

      const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
        const items = Array.from(e.clipboardData?.items || []);
        const imageFiles = items
          .filter((item) => item.type.startsWith('image/'))
          .map((item) => item.getAsFile())
          .filter((f): f is File => Boolean(f));
        if (imageFiles.length > 0) {
          e.preventDefault();
          void handleUploadFiles(imageFiles);
        }
      };

      const handleSend = async () => {
        if (!currentUserId) {
          document.getElementById('auth-button')?.click();
          return;
        }
        const trimmed = content.trim();
        if (!trimmed && images.length === 0) {
          message.warning('请输入评论内容或上传图片');
          return;
        }
        setSubmitting(true);
        try {
          const ok = await onSubmitRoot({ content: trimmed, images });
          if (ok) {
            setContent('');
            setImages([]);
          }
        } finally {
          setSubmitting(false);
        }
      };

      return (
        <div className="comment-box">
          <div className="comment-box__avatar">
            {currentUserAvatar ? (
              <img src={currentUserAvatar} alt="用户头像" />
            ) : (
              <Avatar size={44} icon={<UserOutlined />} />
            )}
          </div>

          <div className="comment-box__input">
            <TextArea
              placeholder={
                currentUserId
                  ? '平等表达，友善交流...（支持表情、上传图片或直接粘贴截图）'
                  : '登录后即可参与评论交流'
              }
              id="comment"
              name="comment"
              autoSize={{ minRows: 2, maxRows: 6 }}
              maxLength={500}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onPaste={handlePaste}
              ref={ref}
            />

            {images.length > 0 && (
              <div className={styles.pendingImages}>
                {images.map((url, idx) => (
                  <div key={`${url}-${idx}`} className={styles.pendingThumb}>
                    <img src={url} alt={`待发送附图 ${idx + 1}`} />
                    <button
                      type="button"
                      className={styles.pendingRemoveBtn}
                      aria-label="移除图片"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <CloseCircleFilled />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="comment-box__actions" style={{ justifyContent: 'space-between' }}>
              <div className={styles.composerTools}>
                <EmojiPickerPopover
                  buttonClassName={styles.toolBtn}
                  onSelect={(emoji) => setContent((prev) => `${prev}${emoji}`.slice(0, 500))}
                />

                <MentionPickerPopover
                  buttonClassName={styles.toolBtn}
                  requireAuth={() => {
                    if (!currentUserId) {
                      document.getElementById('auth-button')?.click();
                      return false;
                    }
                    return true;
                  }}
                  onSelect={(name) => setContent((prev) => `${prev}@${name} `.slice(0, 500))}
                />

                <button
                  type="button"
                  className={styles.toolBtn}
                  disabled={uploading || images.length >= MAX_COMMENT_IMAGES}
                  title={`上传图片（≤${MAX_COMMENT_IMAGE_MB}MB，最多${MAX_COMMENT_IMAGES}张）`}
                  onClick={() => {
                    if (!currentUserId) {
                      document.getElementById('auth-button')?.click();
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                >
                  {uploading ? <LoadingOutlined /> : <PictureOutlined />}
                  <span>
                    图片{images.length > 0 ? ` (${images.length}/${MAX_COMMENT_IMAGES})` : ''}
                  </span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
              </div>

              <div className={styles.composerRight}>
                <span className="comment-box__count">{content.length} / 500</span>
                <Button
                  type="primary"
                  loading={submitting}
                  disabled={uploading}
                  onClick={() => void handleSend()}
                >
                  发送评论
                </Button>
              </div>
            </div>
          </div>
        </div>
      );
    }
  )
);
CommentComposer.displayName = 'CommentComposer';

const CommentSection = forwardRef<TextAreaRef, CommentSectionProps>(
  (
    {
      articleId,
      articleAuthorId,
      commentCount,
      currentUserId,
      currentUserAvatar,
      onCommentCountChange
    },
    ref
  ) => {
    const navigate = useNavigate();
    const { role, roleCode } = useAppSelector((state) => state.userInfo);

    const [loading, setLoading] = useState(true);
    const [initialized, setInitialized] = useState(false);
    const [sort, setSort] = useState<'hot' | 'latest'>('hot');
    const [pageNum, setPageNum] = useState(1);
    const [total, setTotal] = useState(0);
    const [comments, setComments] = useState<CommentItem[]>([]);
    const [subMap, setSubMap] = useState<Record<string, SubState>>({});
    const [expandedContentMap, setExpandedContentMap] = useState<Record<string, boolean>>({});

    const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
    const [replyContent, setReplyContent] = useState('');
    const [replyImages, setReplyImages] = useState<string[]>([]);
    const [replyUploading, setReplyUploading] = useState(false);
    const [replySubmitting, setReplySubmitting] = useState(false);
    const replyFileInputRef = useRef<HTMLInputElement>(null);

    const rootCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const loadSeqRef = useRef(0);

    const isAdmin =
      roleCode === 'super_admin' ||
      roleCode === 'admin' ||
      Number(role) === 1 ||
      Number(role) === 2;
    const canPin = Boolean(
      currentUserId &&
        (isAdmin || (articleAuthorId && String(articleAuthorId) === String(currentUserId)))
    );

    const loadComments = useCallback(
      async (targetPage = pageNum, targetSort = sort, resetSub = false) => {
        if (!articleId) return;
        const seq = ++loadSeqRef.current;
        setLoading(true);
        try {
          const res = await api.commentApi.getArticleComments(articleId, {
            pageNum: targetPage,
            pageSize: ROOT_PAGE_SIZE,
            sort: targetSort
          });
          if (seq !== loadSeqRef.current) return;
          setComments(res.data.list || []);
          setTotal(res.data.total || 0);
          if (resetSub) {
            setSubMap({});
          }
          onCommentCountChange?.(res.data.articleCommentCount ?? 0);
        } finally {
          if (seq === loadSeqRef.current) {
            setLoading(false);
            setInitialized(true);
          }
        }
      },
      [articleId, pageNum, sort, onCommentCountChange]
    );

    useEffect(() => {
      setPageNum(1);
      void loadComments(1, sort, true);
    }, [articleId, sort]); // eslint-disable-line react-hooks/exhaustive-deps

    const requireLogin = () => {
      if (!currentUserId) {
        document.getElementById('auth-button')?.click();
        return false;
      }
      return true;
    };

    const handleSendRoot = useCallback(
      async ({
        content: trimmed,
        images
      }: {
        content: string;
        images: string[];
      }): Promise<boolean> => {
        const res = await api.commentApi.createComment(articleId, {
          content: trimmed,
          images
        });
        const created = res.data;
        message.success('评论发表成功');
        onCommentCountChange?.(commentCount + 1);
        if (pageNum === 1 && created) {
          setComments((prev) => {
            const pinned = prev.filter((c) => c.isTop);
            const normal = prev.filter((c) => !c.isTop);
            return [...pinned, { ...created, repliesPreview: [] }, ...normal];
          });
          setTotal((prev) => prev + 1);
        } else {
          setPageNum(1);
          await loadComments(1, sort);
        }
        return true;
      },
      [articleId, commentCount, loadComments, onCommentCountChange, pageNum, sort]
    );

    const loadRepliesPage = useCallback(
      async (rootId: EntityId, targetPage: number, previewFallback: CommentItem[] = []) => {
        const key = String(rootId);
        setSubMap((prev) => {
          const existing = prev[key];
          const hasExistingList = Boolean(existing?.list?.length);
          return {
            ...prev,
            [key]: {
              // 首次展开拉取期间先维持折叠态（保留现有 2 条预览，防止列表清空闪动塌陷），拿到数据后再平滑切换为展开态
              expanded: Boolean(existing?.expanded),
              loading: true,
              list: hasExistingList ? existing!.list : previewFallback,
              total: existing?.total || previewFallback.length,
              pageNum: targetPage
            }
          };
        });
        try {
          const res = await api.commentApi.getCommentReplies(rootId, {
            pageNum: targetPage,
            pageSize: REPLY_PAGE_SIZE
          });
          setSubMap((prev) => ({
            ...prev,
            [key]: {
              expanded: true,
              loading: false,
              list: res.data.list || [],
              total: res.data.total || 0,
              pageNum: targetPage
            }
          }));
        } catch {
          setSubMap((prev) => ({
            ...prev,
            [key]: {
              ...(prev[key] || { expanded: false, list: previewFallback, total: 0, pageNum: 1 }),
              loading: false
            }
          }));
        }
      },
      []
    );

    // B 站风格展开/收起：已拉取过且条数一致时秒开（零闪烁）；收起时若一级评论顶部已滚出视口上方则平滑回锚
    const handleToggleSubExpand = (root: CommentItem) => {
      const key = String(root.id);
      const current = subMap[key];
      if (current?.loading) return;

      if (current?.expanded) {
        setSubMap((prev) => ({
          ...prev,
          [key]: { ...current, expanded: false }
        }));
        const cardEl = rootCardRefs.current[key];
        if (cardEl) {
          const rect = cardEl.getBoundingClientRect();
          if (rect.top < 80) {
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }
      } else if (current?.list?.length && current.total === Number(root.replyCount || 0)) {
        setSubMap((prev) => ({
          ...prev,
          [key]: { ...current, expanded: true }
        }));
      } else {
        void loadRepliesPage(root.id, 1, root.repliesPreview || []);
      }
    };

    const handleUploadReplyFiles = async (files: File[]) => {
      if (!requireLogin()) return;
      const remain = MAX_COMMENT_IMAGES - replyImages.length;
      if (remain <= 0) {
        message.warning(`单条回复最多上传 ${MAX_COMMENT_IMAGES} 张图片`);
        return;
      }
      setReplyUploading(true);
      try {
        const urls: string[] = [];
        for (const file of files.slice(0, remain)) {
          const url = await uploadSingleCommentImage(file);
          if (url) urls.push(url);
        }
        if (urls.length > 0) {
          setReplyImages((prev) => [...prev, ...urls].slice(0, MAX_COMMENT_IMAGES));
        }
      } finally {
        setReplyUploading(false);
      }
    };

    // 局部增量插入新回复（零整页重载闪烁）
    const handleSendReply = async () => {
      if (!replyTarget || !requireLogin()) return;
      const trimmed = replyContent.trim();
      if (!trimmed && replyImages.length === 0) {
        message.warning('请输入回复内容或上传图片');
        return;
      }
      setReplySubmitting(true);
      try {
        const res = await api.commentApi.createComment(articleId, {
          content: trimmed,
          images: replyImages,
          rootCommentId: replyTarget.rootCommentId,
          parentId: replyTarget.parentId,
          replyToUserId: replyTarget.replyToUserId
        });
        const created = res.data;
        const targetRootKey = String(replyTarget.rootCommentId);
        setReplyContent('');
        setReplyImages([]);
        setReplyTarget(null);
        message.success('回复成功');
        onCommentCountChange?.(commentCount + 1);

        setComments((prev) =>
          prev.map((c) => {
            if (String(c.id) !== targetRootKey) return c;
            const prevPreview = c.repliesPreview || [];
            const nextPreview =
              prevPreview.length < 2 && created ? [...prevPreview, created] : prevPreview;
            return {
              ...c,
              replyCount: Number(c.replyCount || 0) + 1,
              repliesPreview: nextPreview
            };
          })
        );

        setSubMap((prev) => {
          const entry = prev[targetRootKey];
          if (!entry || !entry.expanded) return prev;
          const nextTotal = entry.total + 1;
          const isOnLastPage = entry.pageNum * REPLY_PAGE_SIZE >= entry.total;
          return {
            ...prev,
            [targetRootKey]: {
              ...entry,
              total: nextTotal,
              list:
                isOnLastPage && entry.list.length < REPLY_PAGE_SIZE && created
                  ? [...entry.list, created]
                  : entry.list
            }
          };
        });
      } finally {
        setReplySubmitting(false);
      }
    };

    // 点赞乐观更新 + 异常回滚
    const applyLikePatch = (
      itemId: EntityId,
      likedByMe: boolean,
      likeCount: number,
      rootIdForSub?: EntityId
    ) => {
      setComments((prev) =>
        prev.map((c) => {
          if (String(c.id) === String(itemId)) return { ...c, likedByMe, likeCount };
          if (c.repliesPreview?.some((s) => String(s.id) === String(itemId))) {
            return {
              ...c,
              repliesPreview: c.repliesPreview.map((s) =>
                String(s.id) === String(itemId) ? { ...s, likedByMe, likeCount } : s
              )
            };
          }
          return c;
        })
      );

      if (rootIdForSub) {
        const key = String(rootIdForSub);
        setSubMap((prev) => {
          const entry = prev[key];
          if (!entry) return prev;
          return {
            ...prev,
            [key]: {
              ...entry,
              list: entry.list.map((s) =>
                String(s.id) === String(itemId) ? { ...s, likedByMe, likeCount } : s
              )
            }
          };
        });
      }
    };

    const handleToggleLike = async (item: CommentItem, rootIdForSub?: EntityId) => {
      if (!requireLogin()) return;
      const prevLiked = Boolean(item.likedByMe);
      const prevCount = Number(item.likeCount || 0);
      const optimisticLiked = !prevLiked;
      const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));

      applyLikePatch(item.id, optimisticLiked, optimisticCount, rootIdForSub);
      try {
        const res = prevLiked
          ? await api.commentApi.unlikeComment(item.id)
          : await api.commentApi.likeComment(item.id);
        applyLikePatch(item.id, res.data.likedByMe, res.data.likeCount, rootIdForSub);
      } catch {
        applyLikePatch(item.id, prevLiked, prevCount, rootIdForSub);
      }
    };

    const handleTogglePin = async (item: CommentItem) => {
      const nextTop = !item.isTop;
      const res = await api.commentApi.pinComment(item.id, nextTop);
      message.success(res.message);
      await loadComments(pageNum, sort);
    };

    const handleDelete = async (item: CommentItem, rootIdForSub?: EntityId) => {
      const res = await api.commentApi.deleteComment(item.id);
      message.success(res.message);
      await loadComments(pageNum, sort);
      if (rootIdForSub && subMap[String(rootIdForSub)]?.expanded) {
        await loadRepliesPage(rootIdForSub, 1);
      }
    };

    const canDeleteItem = (item: CommentItem) =>
      Boolean(
        currentUserId && (canPin || (item.userId && String(item.userId) === String(currentUserId)))
      );

    const handleDirectMessage = (targetUserId: EntityId | null) => {
      if (!targetUserId || !requireLogin()) return;
      navigate(`/notify?tab=dm&peerId=${encodeURIComponent(String(targetUserId))}`);
    };

    const renderCommentContent = (item: CommentItem) => {
      const key = String(item.id);
      const long = isLongContent(item.content);
      const expanded = Boolean(expandedContentMap[key]);
      const imgs = Array.isArray(item.images) ? item.images.filter(Boolean) : [];
      return (
        <>
          {item.content && (
            <div
              className={`${styles.contentText}${long && !expanded ? ` ${styles.contentClamped}` : ''}`}
            >
              {renderTextWithMentions(item.content)}
            </div>
          )}
          {long && (
            <button
              type="button"
              className={styles.expandContentBtn}
              onClick={() => setExpandedContentMap((prev) => ({ ...prev, [key]: !prev[key] }))}
            >
              {expanded ? '收起全文' : '展开全文'}
            </button>
          )}
          {imgs.length > 0 && (
            <div className={styles.commentImages}>
              <Image.PreviewGroup>
                {imgs.map((src, idx) => (
                  <Image
                    key={`${key}-img-${idx}`}
                    src={src}
                    width={imgs.length === 1 ? 148 : 96}
                    height={imgs.length === 1 ? 148 : 96}
                    className={styles.commentImageThumb}
                    alt={`评论图片 ${idx + 1}`}
                  />
                ))}
              </Image.PreviewGroup>
            </div>
          )}
        </>
      );
    };

    const renderInlineReplyEditor = () => {
      if (!replyTarget) return null;
      return (
        <div className={styles.replyEditor}>
          <TextArea
            autoFocus
            autoSize={{ minRows: 2, maxRows: 5 }}
            maxLength={500}
            placeholder={`回复 @${replyTarget.replyToUsername}...（支持表情、@用户或粘贴截图）`}
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            onPaste={(e) => {
              const items = Array.from(e.clipboardData?.items || []);
              const imageFiles = items
                .filter((item) => item.type.startsWith('image/'))
                .map((item) => item.getAsFile())
                .filter((f): f is File => Boolean(f));
              if (imageFiles.length > 0) {
                e.preventDefault();
                void handleUploadReplyFiles(imageFiles);
              }
            }}
          />

          {replyImages.length > 0 && (
            <div className={styles.pendingImages}>
              {replyImages.map((url, idx) => (
                <div key={`${url}-${idx}`} className={styles.pendingThumb}>
                  <img src={url} alt={`待发送回复附图 ${idx + 1}`} />
                  <button
                    type="button"
                    className={styles.pendingRemoveBtn}
                    aria-label="移除图片"
                    onClick={() => setReplyImages((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <CloseCircleFilled />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className={styles.replyEditorActions}>
            <div className={styles.composerTools}>
              <EmojiPickerPopover
                buttonClassName={styles.toolBtn}
                onSelect={(emoji) => setReplyContent((prev) => `${prev}${emoji}`.slice(0, 500))}
              />
              <MentionPickerPopover
                buttonClassName={styles.toolBtn}
                requireAuth={requireLogin}
                onSelect={(name) => setReplyContent((prev) => `${prev}@${name} `.slice(0, 500))}
              />
              <button
                type="button"
                className={styles.toolBtn}
                disabled={replyUploading || replyImages.length >= MAX_COMMENT_IMAGES}
                onClick={() => replyFileInputRef.current?.click()}
              >
                {replyUploading ? <LoadingOutlined /> : <PictureOutlined />}
                <span>
                  图片
                  {replyImages.length > 0 ? ` (${replyImages.length}/${MAX_COMMENT_IMAGES})` : ''}
                </span>
              </button>
              <input
                ref={replyFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = '';
                  if (files.length > 0) {
                    void handleUploadReplyFiles(files);
                  }
                }}
              />
            </div>

            <div className={styles.composerRight}>
              <span className={styles.replyCharCount}>{replyContent.length} / 500</span>
              <Button
                size="small"
                onClick={() => {
                  setReplyTarget(null);
                  setReplyImages([]);
                }}
              >
                取消
              </Button>
              <Button
                size="small"
                type="primary"
                loading={replySubmitting}
                disabled={replyUploading}
                onClick={() => void handleSendReply()}
              >
                发送回复
              </Button>
            </div>
          </div>
        </div>
      );
    };

    return (
      <div id="article-comment-section" className="article-comment">
        <div className={styles.headerRow}>
          <div className={styles.headerTitle}>文章评论（{commentCount}）</div>
          <Segmented
            size="small"
            value={sort}
            options={[
              { label: '最热', value: 'hot' },
              { label: '最新', value: 'latest' }
            ]}
            onChange={(val) => setSort(val as 'hot' | 'latest')}
          />
        </div>

        <CommentComposer
          ref={ref}
          currentUserId={currentUserId}
          currentUserAvatar={currentUserAvatar}
          onSubmitRoot={handleSendRoot}
        />

        <Spin spinning={initialized && loading}>
          <div className={styles.listWrap}>
            {!initialized ? (
              <div
                style={{ padding: '12px 4px', display: 'flex', flexDirection: 'column', gap: 20 }}
              >
                <Skeleton active avatar={{ size: 38 }} paragraph={{ rows: 2 }} />
                <Skeleton active avatar={{ size: 38 }} paragraph={{ rows: 2 }} />
              </div>
            ) : comments.length === 0 ? (
              <Empty description="暂无评论，来抢个沙发吧" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              comments.map((root) => {
                const rootKey = String(root.id);
                const subState = subMap[rootKey];
                const isExpanded = Boolean(subState?.expanded);
                const visibleReplies = isExpanded
                  ? subState?.list || []
                  : root.repliesPreview || [];
                const totalReplies = isExpanded
                  ? subState?.total || root.replyCount
                  : root.replyCount;
                const totalReplyPages = Math.max(1, Math.ceil(totalReplies / REPLY_PAGE_SIZE));

                return (
                  <div
                    key={root.id}
                    ref={(el) => {
                      rootCardRefs.current[rootKey] = el;
                    }}
                    className={`${styles.commentCard}${root.isTop ? ` ${styles.commentCardPinned}` : ''}`}
                  >
                    <div className={styles.itemRow}>
                      <UserProfilePopover userId={root.userId}>
                        <Avatar
                          size={38}
                          src={root.user?.avatar || undefined}
                          icon={<UserOutlined />}
                        />
                      </UserProfilePopover>
                      <div className={styles.itemBody}>
                        <div className={styles.metaRow}>
                          <UserProfilePopover userId={root.userId}>
                            <span className={styles.authorName}>
                              {root.user?.username || '匿名用户'}
                            </span>
                          </UserProfilePopover>
                          {root.isTop && (
                            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                              置顶
                            </Tag>
                          )}
                          {root.isArticleAuthor && (
                            <Tag color="cyan" style={{ marginInlineEnd: 0 }}>
                              作者
                            </Tag>
                          )}
                          <span className={styles.timeText}>
                            {dayjs(root.createdAt).format('YYYY-MM-DD HH:mm')}
                          </span>
                        </div>

                        {renderCommentContent(root)}

                        <div className={styles.actionsRow}>
                          <button
                            type="button"
                            className={`${styles.actionBtn}${root.likedByMe ? ` ${styles.actionBtnActive}` : ''}`}
                            onClick={() => void handleToggleLike(root)}
                          >
                            {root.likedByMe ? <LikeFilled /> : <LikeOutlined />}
                            <span>{root.likeCount > 0 ? root.likeCount : '点赞'}</span>
                          </button>

                          <button
                            type="button"
                            className={styles.actionBtn}
                            onClick={() => {
                              if (!requireLogin()) return;
                              setReplyTarget({
                                rootCommentId: root.id,
                                parentId: root.id,
                                replyToUserId: root.userId,
                                replyToUsername: root.user?.username || '该用户'
                              });
                              setReplyContent('');
                            }}
                          >
                            <MessageOutlined />
                            <span>回复</span>
                          </button>

                          {canPin && (
                            <button
                              type="button"
                              className={`${styles.actionBtn}${root.isTop ? ` ${styles.actionBtnActive}` : ''}`}
                              onClick={() => void handleTogglePin(root)}
                            >
                              {root.isTop ? <PushpinFilled /> : <PushpinOutlined />}
                              <span>{root.isTop ? '取消置顶' : '置顶'}</span>
                            </button>
                          )}

                          {currentUserId &&
                            root.userId &&
                            String(root.userId) !== String(currentUserId) && (
                              <button
                                type="button"
                                className={styles.actionBtn}
                                onClick={() => handleDirectMessage(root.userId)}
                              >
                                <MailOutlined />
                                <span>私信</span>
                              </button>
                            )}

                          {canDeleteItem(root) && (
                            <Popconfirm
                              title="确认删除该评论及其全部子回复？"
                              okText="删除"
                              cancelText="取消"
                              onConfirm={() => void handleDelete(root)}
                            >
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                              >
                                <DeleteOutlined />
                                <span>删除</span>
                              </button>
                            </Popconfirm>
                          )}
                        </div>

                        {replyTarget &&
                          String(replyTarget.rootCommentId) === rootKey &&
                          String(replyTarget.parentId) === rootKey &&
                          renderInlineReplyEditor()}

                        {totalReplies > 0 && (
                          <div className={styles.subListWrap}>
                            <Spin spinning={Boolean(isExpanded && subState?.loading)}>
                              {visibleReplies.map((sub) => (
                                <div key={sub.id} className={styles.subItem}>
                                  <div className={styles.itemRow}>
                                    <UserProfilePopover userId={sub.userId}>
                                      <Avatar
                                        size={28}
                                        src={sub.user?.avatar || undefined}
                                        icon={<UserOutlined />}
                                      />
                                    </UserProfilePopover>
                                    <div className={styles.itemBody}>
                                      <div className={styles.metaRow}>
                                        <UserProfilePopover userId={sub.userId}>
                                          <span className={styles.authorName}>
                                            {sub.user?.username || '匿名用户'}
                                          </span>
                                        </UserProfilePopover>
                                        {sub.isArticleAuthor && (
                                          <Tag color="cyan" style={{ marginInlineEnd: 0 }}>
                                            作者
                                          </Tag>
                                        )}
                                        {sub.replyToUser && (
                                          <span className={styles.replyHint}>
                                            回复 @{sub.replyToUser.username}
                                          </span>
                                        )}
                                        <span className={styles.timeText}>
                                          {dayjs(sub.createdAt).format('MM-DD HH:mm')}
                                        </span>
                                      </div>

                                      {renderCommentContent(sub)}

                                      <div className={styles.actionsRow}>
                                        <button
                                          type="button"
                                          className={`${styles.actionBtn}${sub.likedByMe ? ` ${styles.actionBtnActive}` : ''}`}
                                          onClick={() => void handleToggleLike(sub, root.id)}
                                        >
                                          {sub.likedByMe ? <LikeFilled /> : <LikeOutlined />}
                                          <span>{sub.likeCount > 0 ? sub.likeCount : '点赞'}</span>
                                        </button>

                                        <button
                                          type="button"
                                          className={styles.actionBtn}
                                          onClick={() => {
                                            if (!requireLogin()) return;
                                            setReplyTarget({
                                              rootCommentId: root.id,
                                              parentId: sub.id,
                                              replyToUserId: sub.userId,
                                              replyToUsername: sub.user?.username || '该用户'
                                            });
                                            setReplyContent('');
                                          }}
                                        >
                                          <MessageOutlined />
                                          <span>回复</span>
                                        </button>

                                        {currentUserId &&
                                          sub.userId &&
                                          String(sub.userId) !== String(currentUserId) && (
                                            <button
                                              type="button"
                                              className={styles.actionBtn}
                                              onClick={() => handleDirectMessage(sub.userId)}
                                            >
                                              <MailOutlined />
                                              <span>私信</span>
                                            </button>
                                          )}

                                        {canDeleteItem(sub) && (
                                          <Popconfirm
                                            title="确认删除这条回复？"
                                            okText="删除"
                                            cancelText="取消"
                                            onConfirm={() => void handleDelete(sub, root.id)}
                                          >
                                            <button
                                              type="button"
                                              className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                                            >
                                              <DeleteOutlined />
                                              <span>删除</span>
                                            </button>
                                          </Popconfirm>
                                        )}
                                      </div>

                                      {replyTarget &&
                                        String(replyTarget.parentId) === String(sub.id) &&
                                        renderInlineReplyEditor()}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </Spin>

                            {!isExpanded && totalReplies > 2 && (
                              <div className={styles.subFooter}>
                                <button
                                  type="button"
                                  className={styles.biliExpandTrigger}
                                  disabled={Boolean(subState?.loading)}
                                  onClick={() => handleToggleSubExpand(root)}
                                >
                                  {subState?.loading ? (
                                    <>
                                      <LoadingOutlined style={{ fontSize: 12 }} />
                                      <span>正在展开全部 {totalReplies} 条回复...</span>
                                    </>
                                  ) : (
                                    <>
                                      <span>
                                        共 <strong>{totalReplies}</strong> 条回复，点击查看
                                      </span>
                                      <DownOutlined style={{ fontSize: 11 }} />
                                    </>
                                  )}
                                </button>
                              </div>
                            )}

                            {isExpanded && (
                              <div className={styles.biliPagerRow}>
                                <div className={styles.biliPagerMeta}>
                                  {totalReplies > REPLY_PAGE_SIZE ? (
                                    <>
                                      <span>共 {totalReplyPages} 页</span>
                                      <Pagination
                                        size="small"
                                        current={subState?.pageNum || 1}
                                        pageSize={REPLY_PAGE_SIZE}
                                        total={totalReplies}
                                        showSizeChanger={false}
                                        onChange={(nextPage) =>
                                          void loadRepliesPage(root.id, nextPage)
                                        }
                                      />
                                    </>
                                  ) : (
                                    <span>共 {totalReplies} 条回复</span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  className={styles.biliExpandTrigger}
                                  onClick={() => handleToggleSubExpand(root)}
                                >
                                  <span>收起</span>
                                  <UpOutlined style={{ fontSize: 11 }} />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Spin>

        {total > ROOT_PAGE_SIZE && (
          <div className={styles.rootPagination}>
            <Pagination
              current={pageNum}
              pageSize={ROOT_PAGE_SIZE}
              total={total}
              showSizeChanger={false}
              onChange={(nextPage) => {
                setPageNum(nextPage);
                void loadComments(nextPage, sort);
              }}
            />
          </div>
        )}
      </div>
    );
  }
);

CommentSection.displayName = 'CommentSection';

export default memo(CommentSection);
