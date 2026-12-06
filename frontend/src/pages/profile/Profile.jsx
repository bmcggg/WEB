import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import Navbar from '../../components/NavBar';
import CreatePost from '../../components/CreatePost';
import PostList from '../../components/PostList';
import NoticeModal from '../../components/NoticeModal';
import MutualFriendsModal from '../../components/MutualFriendsModal';
import SocialGraphModal from '../../components/SocialGraphModal';
import FollowListModal from '../../components/FollowListModal';
import { assetUrl, fetchAPI } from '../../services/api';
import { acquireMedia } from '../../services/media';
import styles from './profile.module.css';

const MAX_BIO_LENGTH = 101;

function readUser() {
  try { return JSON.parse(localStorage.getItem('fella_user') || 'null'); }
  catch { return null; }
}

function formatBirthDate(value) {
  if (!value) return '';
  const parts = String(value).slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value;
}

function AuthPhoto({ url, alt }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let active = true;
    const handle = acquireMedia(url);
    handle.promise
      .then((objectUrl) => {
        if (active) setSrc(objectUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
      handle.release();
    };
  }, [url]);

  return src ? (
    <img
      src={src}
      alt={alt || 'Ảnh đã tải lên'}
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
    />
  ) : null;
}

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [friends, setFriends] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    full_name: '',
    bio: '',
    birth_date: '',
    hometown: '',
    workplace: '',
  });
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [postRevision, setPostRevision] = useState(0);
  const [isMutualModalOpen, setIsMutualModalOpen] = useState(false);
  const [isGraphModalOpen, setIsGraphModalOpen] = useState(false);
  const [followListType, setFollowListType] = useState(null);

  const [modal, setModal] = useState({
    isOpen: false,
    type: 'info',
    title: '',
    message: '',
    confirmText: 'OK',
    cancelText: null,
    onConfirm: null,
    onCancel: null,
  });

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentUser = readUser();
  const targetUserId = searchParams.get('id') || currentUser?.id;
  const isOwnProfile = String(currentUser?.id) === String(targetUserId);

  useEffect(() => {
    if (!targetUserId) {
      navigate('/login', { replace: true });
      return;
    }
    let active = true;

    fetchAPI(`/auth/profile/${encodeURIComponent(targetUserId)}`)
      .then((response) => {
        if (active) {
          const data = response.data || response;
          setActiveTab('all');
          setIsEditing(false);
          setProfile(data);
          setEditForm({
            full_name: data.full_name || '',
            bio: data.bio || '',
            birth_date: data.birth_date || '',
            hometown: data.hometown || '',
            workplace: data.workplace || '',
          });
        }
      })
      .catch((error) => {
        if (active) setProfile({ error: error.message });
      });

    fetchAPI(`/social/friends/${encodeURIComponent(targetUserId)}`)
      .then((response) => {
        if (active) {
          setFriends(response.data || []);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [navigate, targetUserId]);

  useEffect(() => {
    if (!targetUserId) return;
    let active = true;
    fetchAPI(`/posts/user/${encodeURIComponent(targetUserId)}?page=1&limit=30`)
      .then((res) => {
        if (!active) return;
        const collected = [];
        for (const post of res.data || []) {
          for (const item of post.media || []) {
            if (item.media_type === 'IMAGE') {
              collected.push({ id: `${post.id}-${item.id}`, media_url: item.media_url });
            }
          }
        }
        setPhotos(collected);
      })
      .catch(() => {
        if (active) setPhotos([]);
      });
    return () => {
      active = false;
    };
  }, [targetUserId, postRevision]);

  const uploadProfileImage = async ({
    event,
    field,
    endpoint,
    successTitle,
    successMessage,
    errorTitle,
    errorMessage,
  }) => {
    const file = event.target.files?.[0];
    if (!file || !currentUser) return;
    const formData = new FormData();
    formData.append(field, file);

    try {
      const result = await fetchAPI(endpoint, {
        method: 'POST',
        body: formData,
      });

      const nextUrl = result[field];
      const updatedUser = { ...currentUser, [field]: nextUrl };
      localStorage.setItem('fella_user', JSON.stringify(updatedUser));
      setProfile((current) => ({ ...current, [field]: nextUrl, posts_count: (current?.posts_count || 0) + 1 }));
      setPostRevision((prev) => prev + 1);

      setModal({
        isOpen: true,
        type: 'success',
        title: successTitle,
        message: successMessage,
        confirmText: 'OK',
      });
    } catch (error) {
      setModal({
        isOpen: true,
        type: 'error',
        title: errorTitle,
        message: error.message || errorMessage,
        confirmText: 'Đóng',
      });
    } finally {
      event.target.value = '';
    }
  };

  const handleAvatarChange = (event) =>
    uploadProfileImage({
      event,
      field: 'avatar',
      endpoint: '/auth/update-avatar',
      successTitle: 'Đổi ảnh đại diện thành công',
      successMessage: 'Ảnh đại diện mới đã được cập nhật.',
      errorTitle: 'Tải ảnh thất bại',
      errorMessage: 'Không thể tải ảnh lên, vui lòng thử lại.',
    });

  const handleCoverChange = (event) =>
    uploadProfileImage({
      event,
      field: 'cover',
      endpoint: '/auth/update-cover',
      successTitle: 'Đã cập nhật ảnh bìa',
      successMessage: 'Ảnh bìa đã được cập nhật.',
      errorTitle: 'Tải ảnh bìa thất bại',
      errorMessage: 'Không thể tải ảnh bìa lên, vui lòng thử lại.',
    });

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!editForm.full_name.trim()) {
      setModal({
        isOpen: true,
        type: 'error',
        title: 'Thiếu thông tin',
        message: 'Họ và tên không được để trống.',
        confirmText: 'Đóng',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        full_name: editForm.full_name.trim(),
        bio: editForm.bio.trim(),
        birth_date: editForm.birth_date.trim() || null,
        hometown: editForm.hometown.trim() || null,
        workplace: editForm.workplace.trim() || null,
      };
      await fetchAPI('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      const updatedUser = {
        ...currentUser,
        ...payload,
      };
      localStorage.setItem('fella_user', JSON.stringify(updatedUser));

      setProfile((current) => ({
        ...current,
        ...payload,
      }));
      setIsEditing(false);

      setModal({
        isOpen: true,
        type: 'success',
        title: 'Cập nhật thành công',
        message: 'Thông tin trang cá nhân đã được lưu.',
        confirmText: 'OK',
      });
    } catch (error) {
      setModal({
        isOpen: true,
        type: 'error',
        title: 'Lỗi cập nhật',
        message: error.message || 'Không thể cập nhật hồ sơ cá nhân.',
        confirmText: 'Đóng',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    if (profile && !profile.error) {
      setEditForm({
        full_name: profile.full_name || '',
        bio: profile.bio || '',
        birth_date: profile.birth_date || '',
        hometown: profile.hometown || '',
        workplace: profile.workplace || '',
      });
    }
  };

  const handleFollow = async () => {
    try {
      await fetchAPI(`/social/follow/${targetUserId}`, { method: 'POST' });
      setProfile((prev) => ({
        ...prev,
        followers_count: (prev.followers_count || 0) + 1,
        relationship: { ...(prev.relationship || {}), is_following: true },
      }));
    } catch (err) {
      setModal({ isOpen: true, type: 'error', title: 'Lỗi', message: err.message, confirmText: 'Đóng' });
    }
  };

  const handleUnfollow = async () => {
    try {
      await fetchAPI(`/social/follow/${targetUserId}`, { method: 'DELETE' });
      setProfile((prev) => ({
        ...prev,
        followers_count: Math.max(0, (prev.followers_count || 0) - 1),
        relationship: { ...(prev.relationship || {}), is_following: false },
      }));
    } catch (err) {
      setModal({ isOpen: true, type: 'error', title: 'Lỗi', message: err.message, confirmText: 'Đóng' });
    }
  };

  const handleSendFriendRequest = async () => {
    try {
      await fetchAPI(`/social/friends/request/${targetUserId}`, { method: 'POST' });
      setProfile((prev) => ({
        ...prev,
        relationship: {
          ...(prev.relationship || {}),
          friendship_status: 'PENDING',
          is_requester: true,
        },
      }));
      setModal({
        isOpen: true,
        type: 'success',
        title: 'Đã gửi lời mời',
        message: 'Lời mời kết bạn đã được gửi.',
        confirmText: 'OK',
      });
    } catch (err) {
      setModal({ isOpen: true, type: 'error', title: 'Lỗi', message: err.message, confirmText: 'Đóng' });
    }
  };

  const handleAcceptFriend = async () => {
    try {
      await fetchAPI(`/social/friends/accept/${targetUserId}`, { method: 'PUT' });
      const friendsRes = await fetchAPI(`/social/friends/${encodeURIComponent(targetUserId)}`).catch(() => null);
      if (friendsRes?.data) {
        setFriends(friendsRes.data);
      }
      setProfile((prev) => ({
        ...prev,
        friends_count: friendsRes?.data ? friendsRes.data.length : (prev.friends_count || 0) + 1,
        relationship: {
          ...(prev.relationship || {}),
          friendship_status: 'ACCEPTED',
        },
      }));
      setModal({
        isOpen: true,
        type: 'success',
        title: 'Thành công',
        message: 'Hai bạn đã trở thành bạn bè.',
        confirmText: 'OK',
      });
    } catch (err) {
      setModal({ isOpen: true, type: 'error', title: 'Lỗi', message: err.message, confirmText: 'Đóng' });
    }
  };

  const handleRemoveFriend = async () => {
    setModal({
      isOpen: true,
      type: 'info',
      title: 'Xác nhận',
      message: 'Xác nhận hủy kết bạn hoặc xóa lời mời?',
      confirmText: 'Xác nhận',
      cancelText: 'Hủy',
      onConfirm: async () => {
        try {
          await fetchAPI(`/social/friends/${targetUserId}`, { method: 'DELETE' });
          const friendsRes = await fetchAPI(`/social/friends/${encodeURIComponent(targetUserId)}`).catch(() => null);
          if (friendsRes?.data) {
            setFriends(friendsRes.data);
          }
          setProfile((prev) => ({
            ...prev,
            friends_count: friendsRes?.data
              ? friendsRes.data.length
              : prev?.relationship?.friendship_status === 'ACCEPTED'
                ? Math.max(0, (prev.friends_count || 0) - 1)
                : prev.friends_count,
            relationship: {
              ...(prev.relationship || {}),
              friendship_status: 'NONE',
              is_requester: false,
            },
          }));
        } catch (err) {
          setModal({ isOpen: true, type: 'error', title: 'Lỗi', message: err.message, confirmText: 'Đóng' });
        }
      },
    });
  };

  const avatar = profile?.avatar ? { backgroundImage: `url('${assetUrl(profile.avatar)}')` } : {};
  const avatarText = (profile?.full_name || profile?.username || 'U').charAt(0).toUpperCase();
  const coverBg = profile?.cover ? { backgroundImage: `url('${assetUrl(profile.cover)}')` } : {};

  return (
    <div className={styles.profilePage}>
      <Navbar />

      <div className={styles.headerContainer}>
        <div className={styles.coverWrapper} style={coverBg}>
          {isOwnProfile && (
            <>
              <label htmlFor="coverInput" className={styles.btnChangeCover}>
                📷 <span>Thêm ảnh bìa</span>
              </label>
              <input
                id="coverInput"
                type="file"
                accept="image/*"
                className={styles.hiddenInput}
                onChange={handleCoverChange}
              />
            </>
          )}
        </div>

        <div className={styles.profileHeaderContent}>
          <div className={styles.avatarOverlapWrapper}>
            <div className={styles.avatarLg} style={avatar}>
              {profile?.avatar ? '' : avatarText}
            </div>
            {isOwnProfile && (
              <>
                <label htmlFor="avatarInput" className={styles.changeAvatarBtn} title="Đổi ảnh đại diện">
                  📷
                </label>
                <input
                  id="avatarInput"
                  type="file"
                  accept="image/*"
                  className={styles.hiddenInput}
                  onChange={handleAvatarChange}
                />
              </>
            )}
          </div>

          <div className={styles.nameAndActions}>
            <div className={styles.nameDetails}>
              <h1 className={styles.profileName}>
                {profile?.error ? 'Không thể tải' : (profile?.full_name || profile?.username || 'Đang tải...')}
              </h1>
              <div className={styles.statsSubtitle} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('friends')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    font: 'inherit',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  {profile?.friends_count ?? friends.length ?? 0} bạn bè
                </button>
                <span className={styles.dot}>•</span>
                <button
                  type="button"
                  onClick={() => setFollowListType('followers')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    font: 'inherit',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                  title="Xem danh sách người theo dõi"
                >
                  {profile?.followers_count || 0} người theo dõi
                </button>
                <span className={styles.dot}>•</span>
                <button
                  type="button"
                  onClick={() => setFollowListType('following')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    font: 'inherit',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                  title="Xem danh sách đang theo dõi"
                >
                  {profile?.following_count || 0} đang theo dõi
                </button>

                {profile?.relationship?.mutual_friends_count > 0 && (
                  <>
                    <span className={styles.dot}>•</span>
                    <button
                      type="button"
                      onClick={() => setIsMutualModalOpen(true)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--primary)',
                        fontWeight: '600',
                        cursor: 'pointer',
                        padding: 0,
                        fontSize: 'inherit',
                      }}
                      title="Xem danh sách bạn chung"
                    >
                      🔗 {profile.relationship.mutual_friends_count} bạn chung
                    </button>
                  </>
                )}
              </div>
              {profile?.bio && (
                <p className={styles.profileBioText}>{profile.bio}</p>
              )}
            </div>

            {isOwnProfile ? (
              <div className={styles.headerButtons} style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className={styles.btnPrimaryAction}
                  onClick={() => setIsEditing((prev) => !prev)}
                >
                  ✏️ Chỉnh sửa trang cá nhân
                </button>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => setIsGraphModalOpen(true)}
                  style={{
                    backgroundColor: 'var(--bg-hover)',
                    color: 'var(--text-primary)',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    border: '1px solid var(--border-color)',
                  }}
                  title="Xem mạng lưới bạn bè"
                >
                  🌐 Mạng lưới bạn bè
                </button>
              </div>
            ) : (
              <div className={styles.headerButtons} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {profile?.relationship?.friendship_status === 'ACCEPTED' ? (
                  <button
                    type="button"
                    onClick={handleRemoveFriend}
                    style={{
                      backgroundColor: 'var(--bg-hover)',
                      color: 'var(--text-primary)',
                      padding: '8px 16px',
                      borderRadius: '6px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    👥 Bạn bè (Hủy kết bạn)
                  </button>
                ) : profile?.relationship?.friendship_status === 'PENDING' ? (
                  profile?.relationship?.is_requester ? (
                    <button
                      type="button"
                      onClick={handleRemoveFriend}
                      style={{
                        backgroundColor: 'var(--bg-hover)',
                        color: 'var(--text-secondary)',
                        padding: '8px 16px',
                        borderRadius: '6px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      ↩ Hủy lời mời
                    </button>
                  ) : (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={handleAcceptFriend}
                        style={{
                          backgroundColor: 'var(--primary)',
                          color: '#fff',
                          padding: '8px 16px',
                          borderRadius: '6px',
                          fontWeight: '600',
                          cursor: 'pointer',
                          border: 'none',
                        }}
                      >
                        ✔ Chấp nhận
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveFriend}
                        style={{
                          backgroundColor: 'var(--bg-hover)',
                          color: 'var(--text-primary)',
                          padding: '8px 16px',
                          borderRadius: '6px',
                          fontWeight: '600',
                          cursor: 'pointer',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        ✖ Xóa
                      </button>
                    </div>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={handleSendFriendRequest}
                    style={{
                      backgroundColor: 'var(--primary)',
                      color: '#fff',
                      padding: '8px 16px',
                      borderRadius: '6px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      border: 'none',
                    }}
                  >
                    + Thêm bạn bè
                  </button>
                )}

                {profile?.relationship?.is_following ? (
                  <button
                    type="button"
                    onClick={handleUnfollow}
                    style={{
                      backgroundColor: 'var(--bg-hover)',
                      color: 'var(--text-primary)',
                      padding: '8px 16px',
                      borderRadius: '6px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    ✔ Đang theo dõi
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFollow}
                    style={{
                      backgroundColor: 'var(--bg-hover)',
                      color: 'var(--text-primary)',
                      padding: '8px 16px',
                      borderRadius: '6px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    + Theo dõi
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsGraphModalOpen(true)}
                  style={{
                    backgroundColor: 'var(--bg-hover)',
                    color: 'var(--text-primary)',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    border: '1px solid var(--border-color)',
                  }}
                  title="Xem mạng lưới bạn bè"
                >
                  🌐 Mạng lưới bạn bè
                </button>
              </div>
            )}
          </div>

          {isEditing && (
            <form onSubmit={handleSaveProfile} className={styles.editFormCard}>
              <div style={{ marginBottom: '12px' }}>
                <label className={styles.formLabel}>Họ và tên</label>
                <input
                  type="text"
                  className={styles.formInput}
                  value={editForm.full_name}
                  onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                  required
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label className={styles.formLabel}>Tiểu sử (Bio)</label>
                <textarea
                  className={styles.bioTextarea}
                  value={editForm.bio}
                  maxLength={MAX_BIO_LENGTH}
                  onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                  placeholder="Mô tả ngắn về bạn..."
                />
                <div className={styles.charCounter}>
                  {MAX_BIO_LENGTH - (editForm.bio?.length || 0)} ký tự còn lại
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <label className={styles.formLabel}>Ngày sinh</label>
                  <input
                    type="date"
                    className={styles.formInput}
                    value={editForm.birth_date}
                    onChange={(e) => setEditForm({ ...editForm, birth_date: e.target.value })}
                  />
                </div>
                <div>
                  <label className={styles.formLabel}>Quê quán</label>
                  <input
                    type="text"
                    className={styles.formInput}
                    maxLength={150}
                    value={editForm.hometown}
                    onChange={(e) => setEditForm({ ...editForm, hometown: e.target.value })}
                    placeholder="Ví dụ: Hà Nội"
                  />
                </div>
                <div>
                  <label className={styles.formLabel}>Nơi làm việc</label>
                  <input
                    type="text"
                    className={styles.formInput}
                    maxLength={150}
                    value={editForm.workplace}
                    onChange={(e) => setEditForm({ ...editForm, workplace: e.target.value })}
                    placeholder="Ví dụ: Đại học Bách khoa Hà Nội"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="submit"
                  disabled={saving}
                  className={styles.btnSaveEdit}
                >
                  {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className={styles.btnCancelEdit}
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          <div className={styles.divider} />

          <nav className={styles.tabsNav}>
            <button
              type="button"
              className={`${styles.tabItem} ${activeTab === 'all' ? styles.tabItemActive : ''}`}
              onClick={() => setActiveTab('all')}
            >
              Bài viết
            </button>
            <button
              type="button"
              className={`${styles.tabItem} ${activeTab === 'about' ? styles.tabItemActive : ''}`}
              onClick={() => setActiveTab('about')}
            >
              Giới thiệu
            </button>
            <button
              type="button"
              className={`${styles.tabItem} ${activeTab === 'friends' ? styles.tabItemActive : ''}`}
              onClick={() => setActiveTab('friends')}
            >
              Bạn bè ({friends.length})
            </button>
            <button
              type="button"
              className={`${styles.tabItem} ${activeTab === 'photos' ? styles.tabItemActive : ''}`}
              onClick={() => setActiveTab('photos')}
            >
              Ảnh ({photos.length})
            </button>
          </nav>
        </div>
      </div>

      <div className={styles.profileBodyLayout}>
        <aside className={styles.leftCol}>
          <section className={styles.card}>
            <h3 className={styles.cardTitle}>Giới thiệu</h3>
            {profile?.bio ? (
              <p className={styles.profileBioText} style={{ marginBottom: '12px', textAlign: 'center' }}>
                {profile.bio}
              </p>
            ) : null}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: isOwnProfile ? '14px' : '0', fontSize: '14px', color: 'var(--text-primary)' }}>
              {profile?.workplace && (
                <div>💼 Làm việc tại <strong>{profile.workplace}</strong></div>
              )}
              {profile?.hometown && (
                <div>🏠 Đến từ <strong>{profile.hometown}</strong></div>
              )}
              {profile?.birth_date && (
                <div>🎂 Sinh ngày <strong>{formatBirthDate(profile.birth_date)}</strong></div>
              )}
              {!profile?.bio && !profile?.workplace && !profile?.hometown && !profile?.birth_date && (
                <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: 0 }}>
                  Chưa có thông tin giới thiệu.
                </p>
              )}
            </div>

            {isOwnProfile && (
              <button
                type="button"
                className={styles.btnSecondaryFull}
                onClick={() => setIsEditing(true)}
              >
                Chỉnh sửa chi tiết
              </button>
            )}
          </section>

          <section className={styles.card}>
            <div className={styles.cardHeaderFlex}>
              <div>
                <h3 className={styles.cardTitle}>Ảnh</h3>
                <p className={styles.cardSubText}>{photos.length} ảnh</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('photos')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--primary)',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Xem tất cả ảnh
              </button>
            </div>

            {photos.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '8px 0' }}>
                Chưa có ảnh nào được tải lên.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px', marginTop: '10px', borderRadius: '8px', overflow: 'hidden' }}>
                {photos.slice(0, 9).map((photo) => (
                  <div
                    key={photo.id}
                    onClick={() => setActiveTab('photos')}
                    style={{ aspectRatio: '1 / 1', backgroundColor: 'var(--bg-hover)', cursor: 'pointer', overflow: 'hidden' }}
                  >
                    <AuthPhoto url={photo.media_url} alt="Ảnh cá nhân" />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={styles.card}>
            <div className={styles.cardHeaderFlex}>
              <div>
                <h3 className={styles.cardTitle}>Bạn bè</h3>
                <p className={styles.cardSubText}>{friends.length} người bạn</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('friends')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--primary)',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Xem tất cả
              </button>
            </div>

            {friends.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '8px 0' }}>
                Chưa có bạn bè nào.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginTop: '10px' }}>
                {friends.slice(0, 6).map((f) => (
                  <Link
                    key={f.id}
                    to={`/profile?id=${f.id}`}
                    style={{ textDecoration: 'none', color: 'inherit', textAlign: 'center' }}
                  >
                    <div
                      style={{
                        width: '100%',
                        paddingTop: '100%',
                        borderRadius: '8px',
                        backgroundColor: 'var(--primary)',
                        color: '#fff',
                        position: 'relative',
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        backgroundImage: f.avatar ? `url('${assetUrl(f.avatar)}')` : 'none',
                      }}
                    >
                      {!f.avatar && (
                        <span
                          style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -50%)',
                            fontWeight: 'bold',
                            fontSize: '18px',
                          }}
                        >
                          {(f.full_name || f.username || 'U').charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        display: 'block',
                        fontSize: '12px',
                        fontWeight: '600',
                        marginTop: '4px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {f.full_name || f.username}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </aside>

        <main className={styles.rightCol}>
          {activeTab === 'all' && (
            <>
              {isOwnProfile && (
                <CreatePost onCreated={() => setPostRevision((prev) => prev + 1)} />
              )}

              <div className={styles.postSectionHeader}>
                <h2 className={styles.sectionTitle}>Bài viết</h2>
                <div className={styles.postFilterActions}>
                  <button type="button" className={styles.btnFilter}>⚙️ Quản lý bài viết</button>
                  <button type="button" className={styles.btnFilter}>⚡ Bộ lọc</button>
                </div>
              </div>

              {targetUserId && (
                <PostList
                  key={`${targetUserId}-${postRevision}`}
                  endpoint={`/posts/user/${encodeURIComponent(targetUserId)}`}
                  emptyMessage="Chưa có bài viết nào."
                  onDeleted={() => setProfile((current) => current ? { ...current, posts_count: Math.max(0, (current.posts_count || 0) - 1) } : current)}
                />
              )}
            </>
          )}

          {activeTab === 'about' && (
            <section style={{ backgroundColor: 'var(--bg-card)', borderRadius: '10px', padding: '20px', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid var(--border-color)' }}>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  Giới thiệu
                </h2>
                {isOwnProfile && (
                  <button
                    type="button"
                    className={styles.btnFilter}
                    onClick={() => setIsEditing(true)}
                  >
                    ✏️ Chỉnh sửa thông tin
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '15px', color: 'var(--text-primary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '20px' }}>📝</span>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Tiểu sử</div>
                    <div>{profile?.bio || 'Chưa cập nhật'}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '20px' }}>💼</span>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Nơi làm việc</div>
                    <div>{profile?.workplace || 'Chưa cập nhật'}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '20px' }}>🏠</span>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Quê quán</div>
                    <div>{profile?.hometown || 'Chưa cập nhật'}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '20px' }}>🎂</span>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Ngày sinh</div>
                    <div>{profile?.birth_date ? formatBirthDate(profile.birth_date) : 'Chưa cập nhật'}</div>
                  </div>
                </div>

                {profile?.created_at && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontSize: '20px' }}>🕒</span>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Tham gia Fella</div>
                      <div>{formatBirthDate(profile.created_at)}</div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === 'photos' && (
            <section style={{ backgroundColor: 'var(--bg-card)', borderRadius: '10px', padding: '16px', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow)' }}>
              <h3 style={{ margin: '0 0 16px', fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)' }}>
                Ảnh ({photos.length})
              </h3>
              {photos.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '30px 0' }}>
                  Chưa có ảnh nào.
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px' }}>
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      style={{ aspectRatio: '1 / 1', borderRadius: '8px', overflow: 'hidden', backgroundColor: 'var(--bg-hover)', border: '1px solid var(--border-color)' }}
                    >
                      <AuthPhoto url={photo.media_url} alt="Ảnh đã đăng" />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === 'friends' && (
            <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '10px', padding: '16px', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow)' }}>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: '0 0 16px', color: 'var(--text-primary)' }}>
                Tất cả bạn bè ({friends.length})
              </h2>

              {friends.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '30px 0' }}>
                  Chưa có bạn bè nào.
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '12px' }}>
                  {friends.map((friend) => (
                    <div
                      key={friend.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '10px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <Link to={`/profile?id=${friend.id}`} style={{ textDecoration: 'none' }}>
                        <div
                          style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '50%',
                            backgroundColor: 'var(--primary)',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: '700',
                            fontSize: '18px',
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                            backgroundImage: friend.avatar ? `url('${assetUrl(friend.avatar)}')` : 'none',
                          }}
                        >
                          {!friend.avatar && (friend.full_name || friend.username || 'U').charAt(0).toUpperCase()}
                        </div>
                      </Link>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <Link
                          to={`/profile?id=${friend.id}`}
                          style={{
                            fontWeight: '600',
                            fontSize: '14px',
                            color: 'var(--text-primary)',
                            textDecoration: 'none',
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {friend.full_name || friend.username}
                        </Link>
                        {friend.bio && (
                          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {friend.bio}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <MutualFriendsModal
        isOpen={isMutualModalOpen}
        targetUserId={targetUserId}
        onClose={() => setIsMutualModalOpen(false)}
      />

      <FollowListModal
        isOpen={Boolean(followListType)}
        targetUserId={targetUserId}
        type={followListType}
        onClose={() => setFollowListType(null)}
      />

      <SocialGraphModal
        isOpen={isGraphModalOpen}
        targetUserId={targetUserId}
        onClose={() => setIsGraphModalOpen(false)}
      />

      <NoticeModal
        isOpen={modal.isOpen}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        confirmText={modal.confirmText || 'OK'}
        cancelText={modal.cancelText}
        onCancel={() => setModal((prev) => ({ ...prev, isOpen: false }))}
        onClose={() => {
          if (modal.onConfirm) modal.onConfirm();
          else setModal((prev) => ({ ...prev, isOpen: false }));
        }}
      />
    </div>
  );
}
