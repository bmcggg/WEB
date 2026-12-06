import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { assetUrl } from '../services/api';
import PostMedia from './PostMedia';
import styles from './PostCard.module.css';
import Comment from './Comment';
import Reaction from './Reaction';

export default function PostCard({ post, currentUser, onSaveToggle, onEdit, onDelete, onShare, onOpenDetail, busy = false }) {
  const owned = Number(currentUser?.id) === post.user_id;
  const name = post.full_name || post.username || 'Người dùng';
  const canShare = Boolean(onShare && post.privacy === 'PUBLIC' && !post.shared_from_id);
  const [showComments, setShowComments] = useState(true);
  const commentsWrapRef = useRef(null);

  const handleCommentClick = () => {
    setShowComments(true);
    requestAnimationFrame(() => {
      const textarea = commentsWrapRef.current?.querySelector('textarea');
      if (textarea) {
        textarea.focus();
        textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  return (
    <article className={styles.postCard} aria-label={'Bài viết của ' + name}>
      <header className={styles.postHeader}>
        <Link to={'/profile?id=' + post.user_id} className={styles.avatarLink} aria-label={'Trang cá nhân ' + name}>
          <div className={styles.avatar} style={post.avatar ? { backgroundImage: 'url("' + assetUrl(post.avatar) + '")' } : {}}>
            {!post.avatar && name.charAt(0).toUpperCase()}
          </div>
        </Link>
        <div className={styles.postInfo}>
          <Link to={'/profile?id=' + post.user_id} className={styles.authorLink}>
            <span className={styles.postAuthor}>{name}</span>
          </Link>
          <span className={styles.postUsername}> @{post.username}</span>
          <div className={styles.postTime}>
            <time dateTime={post.created_at}>{new Date(post.created_at).toLocaleString('vi-VN')}</time>
            {' · '}{post.privacy === 'PUBLIC' ? 'Công khai' : post.privacy === 'FRIENDS' ? 'Bạn bè' : 'Chỉ mình tôi'}
            {post.updated_at && new Date(post.updated_at) > new Date(post.created_at) && ' · Đã chỉnh sửa'}
          </div>
        </div>
        <div className={styles.headerActions}>
          {onOpenDetail && (
            <button type="button" onClick={() => onOpenDetail(post)} title="Xem chi tiết">
              Chi tiết
            </button>
          )}
          {onSaveToggle && (
            <button type="button" disabled={busy} aria-pressed={post.is_saved} onClick={() => onSaveToggle(post)}>
              {post.is_saved ? 'Bỏ lưu' : 'Lưu bài'}
            </button>
          )}
          {owned && onEdit && (
            <button type="button" disabled={busy} onClick={() => onEdit(post)}>
              Sửa
            </button>
          )}
          {owned && onDelete && (
            <button type="button" disabled={busy} className={styles.danger} onClick={() => onDelete(post)}>
              Xóa
            </button>
          )}
        </div>
      </header>

      <p className={styles.postContent}>{post.content}</p>
      <div className={styles.mediaGrid}>
        {(post.media || []).map((media) => <PostMedia key={media.id} media={media} />)}
      </div>

      {post.shared_from_id && (
        <blockquote className={styles.sharedOriginal}>
          {post.shared_post ? (
            <>
              <Link to={'/profile?id=' + post.shared_post.user_id}>
                {post.shared_post.full_name || post.shared_post.username}
              </Link>
              <p className={styles.postContent}>{post.shared_post.content}</p>
              <div className={styles.mediaGrid}>
                {post.shared_post.media.map((media) => <PostMedia key={media.id} media={media} />)}
              </div>
            </>
          ) : (
            <p>Bài viết gốc không còn khả dụng.</p>
          )}
        </blockquote>
      )}

      <div className={styles.fbActionBar}>
        <div className={styles.fbActionSlot}>
          <Reaction targetType="post" postId={post.id} currentUser={currentUser} />
        </div>
        <button
          type="button"
          className={styles.fbActionBtn}
          onClick={handleCommentClick}
        >
          <span>💬</span>
          <span>Bình luận</span>
        </button>
        <button
          type="button"
          className={styles.fbActionBtn}
          disabled={busy || !canShare}
          onClick={() => canShare && onShare(post)}
          title={canShare ? 'Chia sẻ bài viết' : 'Chỉ có thể chia sẻ bài viết công khai'}
        >
          <span>↗️</span>
          <span>Chia sẻ</span>
        </button>
      </div>

      {showComments && (
        <div className={styles.commentsArea} ref={commentsWrapRef}>
          <Comment postId={post.id} currentUser={currentUser} />
        </div>
      )}
    </article>
  );
}
