import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import Navbar from '../../components/NavBar';
import { assetUrl, readUser } from '../../services/api';
import {
  banAdminUser,
  deleteAdminPost,
  getAdminPosts,
  getAdminUsers,
} from '../../services/adminApi';
import styles from './admin.module.css';

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function Avatar({ user, className = '' }) {
  const name = user?.full_name || user?.username || 'U';
  return (
    <div
      className={`${styles.avatar} ${className}`}
      style={user?.avatar ? { backgroundImage: `url("${assetUrl(user.avatar)}")` } : undefined}
      aria-label={name}
    >
      {!user?.avatar && name.charAt(0).toUpperCase()}
    </div>
  );
}

export default function Admin() {
  const user = readUser() || {};
  const isAdmin = String(user.role || '').toUpperCase() === 'ADMIN';
  const [activeTab, setActiveTab] = useState('users');
  const [userSearch, setUserSearch] = useState('');
  const [postSearch, setPostSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [userError, setUserError] = useState('');
  const [postError, setPostError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadUsers = useCallback(async (search = '') => {
    setLoadingUsers(true);
    setUserError('');
    try {
      setUsers(await getAdminUsers(search));
    } catch (error) {
      setUserError(error.message || 'Không thể tải danh sách người dùng.');
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const loadPosts = useCallback(async (search = '') => {
    setLoadingPosts(true);
    setPostError('');
    try {
      setPosts(await getAdminPosts(search));
    } catch (error) {
      setPostError(error.message || 'Không thể tải danh sách bài viết.');
    } finally {
      setLoadingPosts(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    loadUsers('');
    loadPosts('');
  }, [isAdmin, loadUsers, loadPosts]); // Tải lần đầu; tìm kiếm được kích hoạt khi submit form.

  const activeCount = useMemo(
    () => users.filter((item) => !item.deleted_at).length,
    [users]
  );
  const bannedCount = users.length - activeCount;

  const handleUserSearch = (event) => {
    event.preventDefault();
    loadUsers(userSearch);
  };

  const handlePostSearch = (event) => {
    event.preventDefault();
    loadPosts(postSearch);
  };

  const handleBanUser = async (target) => {
    const displayName = target.full_name || target.username || `ID ${target.id}`;
    if (target.deleted_at) return;
    if (!window.confirm(`Bạn chắc chắn muốn khóa tài khoản “${displayName}” không? Người này sẽ không thể tiếp tục sử dụng tài khoản.`)) return;

    setBusyId(`user-${target.id}`);
    setNotice('');
    setUserError('');
    try {
      await banAdminUser(target.id);
      setUsers((current) => current.map((item) =>
        item.id === target.id ? { ...item, deleted_at: new Date().toISOString() } : item
      ));
      setNotice(`Đã khóa tài khoản ${displayName}.`);
    } catch (error) {
      setUserError(error.message || 'Không thể khóa tài khoản.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePost = async (post) => {
    const preview = (post.content || '').trim().slice(0, 120);
    if (!window.confirm(`Bạn chắc chắn muốn xóa bài viết này?\n\n“${preview || '(Bài viết không có nội dung văn bản)'}”\n\nThao tác này không thể hoàn tác.`)) return;

    setBusyId(`post-${post.id}`);
    setNotice('');
    setPostError('');
    try {
      await deleteAdminPost(post.id);
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setNotice(`Đã xóa bài viết #${post.id}.`);
    } catch (error) {
      setPostError(error.message || 'Không thể xóa bài viết.');
    } finally {
      setBusyId(null);
    }
  };

  if (!user.id) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/feed" replace />;

  return (
    <>
      <Navbar />
      <main className={styles.page}>
        <div className={styles.container}>
          <section className={styles.heading}>
            <div>
              <span className={styles.eyebrow}>FELLA • SYSTEM ADMINISTRATION</span>
              <h1>Trung tâm quản trị</h1>
              <p>Quản lý tài khoản và kiểm duyệt nội dung trên hệ thống.</p>
            </div>
            <div className={styles.adminBadge}>🛡️ ADMIN</div>
          </section>

          {notice && (
            <div className={styles.successNotice} role="status">
              <span>✓</span> {notice}
              <button type="button" onClick={() => setNotice('')} aria-label="Đóng thông báo">×</button>
            </div>
          )}

          <section className={styles.statsGrid} aria-label="Tổng quan">
            <article className={styles.statCard}>
              <span className={styles.statIcon}>👥</span>
              <div><span className={styles.statLabel}>Người dùng trong kết quả</span><strong>{users.length}</strong></div>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statIcon}>🟢</span>
              <div><span className={styles.statLabel}>Tài khoản đang hoạt động</span><strong>{activeCount}</strong></div>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statIcon}>🔒</span>
              <div><span className={styles.statLabel}>Tài khoản đã khóa</span><strong>{bannedCount}</strong></div>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statIcon}>📝</span>
              <div><span className={styles.statLabel}>Bài viết trong kết quả</span><strong>{posts.length}</strong></div>
            </article>
          </section>

          <section className={styles.panel}>
            <div className={styles.tabs} role="tablist" aria-label="Khu vực quản trị">
              <button
                type="button" role="tab" aria-selected={activeTab === 'users'}
                className={activeTab === 'users' ? styles.activeTab : ''}
                onClick={() => setActiveTab('users')}
              >👥 Quản lý người dùng</button>
              <button
                type="button" role="tab" aria-selected={activeTab === 'posts'}
                className={activeTab === 'posts' ? styles.activeTab : ''}
                onClick={() => setActiveTab('posts')}
              >🛡️ Kiểm duyệt bài viết</button>
            </div>

            {activeTab === 'users' ? (
              <div className={styles.tabContent}>
                <div className={styles.sectionHeader}>
                  <div><h2>Danh sách người dùng</h2><p>Tìm theo tên, username hoặc email. Admin không xuất hiện trong danh sách này.</p></div>
                  <button type="button" className={styles.refreshButton} onClick={() => loadUsers(userSearch)} disabled={loadingUsers}>↻ Làm mới</button>
                </div>
                <form className={styles.searchForm} onSubmit={handleUserSearch}>
                  <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Nhập tên, username hoặc email..." maxLength={100} />
                  <button type="submit" disabled={loadingUsers}>{loadingUsers ? 'Đang tìm...' : 'Tìm kiếm'}</button>
                </form>
                {userError && <div className={styles.errorNotice} role="alert">{userError}</div>}
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead><tr><th>Người dùng</th><th>Email</th><th>Ngày tham gia</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                    <tbody>
                      {users.map((item) => {
                        const banned = Boolean(item.deleted_at);
                        return (
                          <tr key={item.id}>
                            <td><div className={styles.userCell}><Avatar user={item} /><div><strong>{item.full_name || item.username}</strong><span>@{item.username} · #{item.id}</span></div></div></td>
                            <td className={styles.emailCell}>{item.email || '—'}</td>
                            <td>{formatDate(item.created_at)}</td>
                            <td><span className={`${styles.status} ${banned ? styles.statusBanned : styles.statusActive}`}>{banned ? 'Đã khóa' : 'Hoạt động'}</span></td>
                            <td><button type="button" className={styles.dangerButton} disabled={banned || busyId === `user-${item.id}`} onClick={() => handleBanUser(item)}>{busyId === `user-${item.id}` ? 'Đang khóa...' : banned ? 'Đã khóa' : 'Khóa tài khoản'}</button></td>
                          </tr>
                        );
                      })}
                      {!loadingUsers && users.length === 0 && <tr><td colSpan="5" className={styles.empty}>Không tìm thấy người dùng phù hợp.</td></tr>}
                      {loadingUsers && <tr><td colSpan="5" className={styles.empty}>Đang tải danh sách người dùng...</td></tr>}
                    </tbody>
                  </table>
                </div>
                <p className={styles.tableFootnote}>Đang hiển thị tối đa 100 kết quả. Khóa tài khoản sẽ vô hiệu hóa quyền sử dụng, không xóa dữ liệu người dùng.</p>
              </div>
            ) : (
              <div className={styles.tabContent}>
                <div className={styles.sectionHeader}>
                  <div><h2>Kiểm duyệt bài viết</h2><p>Tìm theo nội dung bài viết, tên hoặc username người đăng.</p></div>
                  <button type="button" className={styles.refreshButton} onClick={() => loadPosts(postSearch)} disabled={loadingPosts}>↻ Làm mới</button>
                </div>
                <form className={styles.searchForm} onSubmit={handlePostSearch}>
                  <input value={postSearch} onChange={(e) => setPostSearch(e.target.value)} placeholder="Tìm nội dung hoặc người đăng..." maxLength={200} />
                  <button type="submit" disabled={loadingPosts}>{loadingPosts ? 'Đang tìm...' : 'Tìm kiếm'}</button>
                </form>
                {postError && <div className={styles.errorNotice} role="alert">{postError}</div>}
                <div className={styles.postList}>
                  {posts.map((post) => (
                    <article className={styles.postCard} key={post.id}>
                      <div className={styles.postHeader}>
                        <div className={styles.userCell}><Avatar user={post} /><div><strong>{post.full_name || post.username || `Người dùng #${post.user_id}`}</strong><span>@{post.username || 'unknown'} · {formatDate(post.created_at)}</span></div></div>
                        <span className={styles.postId}>Bài viết #{post.id}</span>
                      </div>
                      <p className={styles.postText}>{post.content?.trim() || 'Bài viết không có nội dung văn bản.'}</p>
                      <div className={styles.postMeta}><span>🌐 {post.privacy || 'Không rõ quyền riêng tư'}</span><span>💬 {Number(post.comments_count) || 0} bình luận</span><span>❤️ {Number(post.reactions_count) || 0} cảm xúc</span></div>
                      <div className={styles.postActions}>
                        <button type="button" className={styles.deleteButton} disabled={busyId === `post-${post.id}`} onClick={() => handleDeletePost(post)}>{busyId === `post-${post.id}` ? 'Đang xóa...' : '🗑 Xóa bài viết vi phạm'}</button>
                      </div>
                    </article>
                  ))}
                  {!loadingPosts && posts.length === 0 && <div className={styles.emptyCard}>Không tìm thấy bài viết phù hợp.</div>}
                  {loadingPosts && <div className={styles.emptyCard}>Đang tải bài viết...</div>}
                </div>
                <p className={styles.tableFootnote}>Đang hiển thị tối đa 100 bài viết mới nhất phù hợp tìm kiếm. Xóa bài viết là thao tác không thể hoàn tác.</p>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
