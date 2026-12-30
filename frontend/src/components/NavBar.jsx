import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import styles from "./navbar.module.css";
import { assetUrl, readUser, logoutAPI, fetchAPI } from "../services/api";
import NoticeModal from "./NoticeModal";
import UserDropdown from "./UserDropdown";
import ChangePasswordModal from "./ChangePasswordModal";
import FellaLogo from "./FellaLogo";
import { getTheme, toggleTheme } from "../utils/theme";

export default function Navbar() {
  const navigate = useNavigate();
  const user = readUser() || {};
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [theme, setAppTheme] = useState(getTheme());
  const [searchQuery, setSearchQuery] = useState("");
  const [isChangePassOpen, setIsChangePassOpen] = useState(false);
  const [modal, setModal] = useState({
    isOpen: false,
    type: "info",
    title: "",
    message: "",
    confirmText: "OK",
    cancelText: null,
    onConfirm: null,
  });

  useEffect(() => {
    const handleThemeChange = (e) => {
      if (e.detail?.theme) setAppTheme(e.detail.theme);
    };
    window.addEventListener("fella-theme-change", handleThemeChange);
    return () => window.removeEventListener("fella-theme-change", handleThemeChange);
  }, []);

  const handleToggleTheme = () => {
    const next = toggleTheme();
    setAppTheme(next);
  };

  const handleLogoutClick = () => {
    setModal({
      isOpen: true,
      type: "info",
      title: "Đăng xuất tài khoản",
      message: "Bạn có chắc chắn muốn đăng xuất khỏi Fella không?",
      confirmText: "Đăng xuất",
      cancelText: "Hủy",
      onConfirm: async () => {
        await logoutAPI();
        setModal({
          isOpen: true,
          type: "success",
          title: "Đăng xuất thành công!",
          message: "Hẹn gặp lại bạn trên Fella!",
          confirmText: "OK",
          cancelText: null,
          onConfirm: () => navigate("/login"),
        });
        setTimeout(() => navigate("/login"), 1000);
      },
    });
  };

  const handleChangePasswordSuccess = () => {
    setIsChangePassOpen(false);
    setModal({
      isOpen: true,
      type: "success",
      title: "Đổi mật khẩu thành công!",
      message: "Vui lòng đăng nhập lại với mật khẩu mới.",
      confirmText: "Đăng nhập ngay",
      cancelText: null,
      onConfirm: () => {
        logoutAPI();
        navigate("/login");
      },
    });
  };

  const handleDeactivateClick = () => {
    setModal({
      isOpen: true,
      type: "error",
      title: "Vô hiệu hóa tài khoản",
      message: "Bạn có chắc chắn muốn vô hiệu hóa tài khoản của mình không? Hành động này sẽ khóa tài khoản cho đến khi được kích hoạt lại.",
      confirmText: "Vô hiệu hóa",
      cancelText: "Hủy",
      onConfirm: async () => {
        try {
          await fetchAPI("/auth/account", { method: "DELETE" });
          localStorage.removeItem("fella_user");
          localStorage.removeItem("fella_token");
          setModal({
            isOpen: true,
            type: "success",
            title: "Đã vô hiệu hóa tài khoản",
            message: "Tài khoản của bạn đã được vô hiệu hóa thành công.",
            confirmText: "OK",
            cancelText: null,
            onConfirm: () => navigate("/login"),
          });
          setTimeout(() => navigate("/login"), 1200);
        } catch (err) {
          setModal({
            isOpen: true,
            type: "error",
            title: "Lỗi",
            message: err.message || "Không thể vô hiệu hóa tài khoản.",
            confirmText: "Đóng",
            cancelText: null,
          });
        }
      },
    });
  };

  const isDark = theme === "dark";

  return (
    <>
      <header className={styles.navbar}>
        {/* KHỐI TRÁI: LOGO TRÒN CHỮ F + FELLA & THANH SEARCH */}
        <div className={styles.navLeft}>
          <div className={styles.brandWrapper}>
            <Link className={styles.brandLink} to="/feed">
              <FellaLogo size={42} />
              <span className={styles.brandText}>Fella</span>
            </Link>
          </div>

          <form
            className={`${styles.searchWrapper} ${isSearchFocused ? styles.searchWrapperActive : ""}`}
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = searchQuery.trim();
              if (!trimmed) return;
              setIsSearchFocused(false);
              navigate(`/search?${new URLSearchParams({ q: trimmed })}`);
            }}
          >
            <span className={styles.searchIcon}>🔍</span>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Tìm kiếm trên Fella"
              maxLength={100}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setIsSearchFocused(false);
              }}
            />
          </form>
        </div>

        {/* LỚP PHỦ MỜ MÀN HÌNH KHI BẤM VÀO THANH TÌM KIẾM */}
        {isSearchFocused && (
          <div
            className={styles.searchBackdrop}
            onClick={() => setIsSearchFocused(false)}
          />
        )}

        {/* KHỐI PHẢI: TIN NHẮN, THÔNG BÁO, ĐÃ LƯU, DARK MODE + AVATAR DROPDOWN */}
        <div className={styles.navRight}>
          <Link to="/feed" className={styles.iconBtn} title="Bảng tin" aria-label="Bảng tin">
            🏠
          </Link>
          <Link to="/friends" className={styles.iconBtn} title="Bạn bè & Gợi ý" aria-label="Bạn bè">
            👥
          </Link>
          <Link to="/chat" className={styles.iconBtn} title="Tin nhắn" aria-label="Tin nhắn">
            💬
          </Link>
          <Link to="/notifications" className={styles.iconBtn} title="Thông báo" aria-label="Thông báo">
            🔔
          </Link>
          <Link to="/saved" className={styles.iconBtn} title="Đã lưu" aria-label="Đã lưu">
            🔖
          </Link>
          {String(user.role || "").toUpperCase() === "ADMIN" && (
            <Link to="/admin" className={styles.adminNavLink} title="Quản trị hệ thống" aria-label="Quản trị hệ thống">
              🛡️ <span>Admin</span>
            </Link>
          )}

          {/* Nút bật/tắt nhanh Dark mode */}
          <button
            type="button"
            className={styles.iconBtn}
            onClick={handleToggleTheme}
            title={isDark ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
          >
            {isDark ? "☀️" : "🌙"}
          </button>

          {/* Nút Avatar người dùng để mở Dropdown */}
          <div className={styles.avatarTriggerWrapper}>
            <button
              type="button"
              className={`${styles.avatarBtn} ${isDropdownOpen ? styles.avatarBtnActive : ""}`}
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              aria-label="Tài khoản của bạn"
              aria-expanded={isDropdownOpen}
            >
              <div
                className={styles.avatar}
                style={user.avatar ? { backgroundImage: `url('${assetUrl(user.avatar)}')` } : {}}
              >
                {!user.avatar &&
                  (user.full_name || user.username || "U").charAt(0).toUpperCase()}
              </div>
              <span className={styles.chevronIcon}>▾</span>
            </button>

            {/* Dropdown Menu xổ xuống */}
            <UserDropdown
              user={user}
              isOpen={isDropdownOpen}
              onClose={() => setIsDropdownOpen(false)}
              onLogoutClick={handleLogoutClick}
              onChangePassClick={() => setIsChangePassOpen(true)}
              onDeactivateClick={handleDeactivateClick}
            />
          </div>
        </div>
      </header>

      {/* MODAL ĐỔI MẬT KHẨU */}
      <ChangePasswordModal
        isOpen={isChangePassOpen}
        onClose={() => setIsChangePassOpen(false)}
        onSuccess={handleChangePasswordSuccess}
      />

      {/* HỘP THOẠI POPUP THÔNG BÁO XÁC NHẬN ĐĂNG XUẤT */}
      <NoticeModal
        isOpen={modal.isOpen}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        confirmText={modal.confirmText || "OK"}
        cancelText={modal.cancelText}
        onCancel={() => setModal((prev) => ({ ...prev, isOpen: false }))}
        onClose={() => {
          if (modal.onConfirm) modal.onConfirm();
          else setModal((prev) => ({ ...prev, isOpen: false }));
        }}
      />
    </>
  );
}
