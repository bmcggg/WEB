import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { fetchAPI } from "../../services/api";
import NoticeModal from "../../components/NoticeModal";
import FellaLogo from "../../components/FellaLogo";
import PasswordField from "../../components/PasswordField";
import styles from "./auth.module.css";

export default function Login() {
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState({
    isOpen: false,
    type: "info",
    title: "",
    message: "",
    confirmText: null,
    cancelText: null,
    onConfirm: null,
  });
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const data = await fetchAPI("/auth/login", {
        method: "POST",
        body: JSON.stringify({ account: account.trim(), password }),
      });

      if (data.token) {
        localStorage.setItem("fella_token", data.token);
      }
      localStorage.setItem("fella_user", JSON.stringify(data.user));

      setModal({
        isOpen: true,
        type: "success",
        title: "Đăng nhập thành công",
        message: "",
        confirmText: null,
        cancelText: null,
        onConfirm: () => navigate("/feed"),
      });

      setTimeout(() => {
        navigate("/feed");
      }, 1000);
    } catch (err) {
      if (err.status === 403) {
        const verifyEmail = err.data?.email || (account.includes("@") ? account.trim() : "");
        setModal({
          isOpen: true,
          type: "info",
          title: "Tài khoản chưa kích hoạt",
          message: "Tài khoản này chưa xác thực OTP. Nhấn Kích hoạt ngay để nhập mã.",
          confirmText: "Kích hoạt ngay",
          onConfirm: () => {
            navigate(`/verify-otp${verifyEmail ? `?email=${encodeURIComponent(verifyEmail)}` : ""}`);
          },
        });
      } else {
        setModal({
          isOpen: true,
          type: "error",
          title: "Đăng nhập thất bại",
          message: err.message || "Tài khoản hoặc mật khẩu không chính xác.",
          confirmText: "Đóng",
          onConfirm: () => setModal((prev) => ({ ...prev, isOpen: false })),
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.authPage}>
      <div className={styles.splitLayout}>
        <div className={styles.brandCol}>
          <div className={styles.brandLogoWrapper}>
            <FellaLogo size={56} />
            <h1 className={styles.brandLogo}>Fella</h1>
          </div>
          <p className={styles.brandSlogan}>
            Fella giúp bạn kết nối và chia sẻ với những người thân yêu trong cuộc sống.
          </p>
        </div>

        <div className={styles.formCol}>
          <div className={styles.authCard}>
            <form onSubmit={handleLogin}>
              <div className={styles.fieldGroup}>
                <div className={styles.inputWrapper}>
                  <input
                    id="login-account"
                    type="text"
                    className={`${styles.formInput} ${styles.formInputNoEye}`}
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                    placeholder="Email hoặc tên người dùng"
                    required
                    autoComplete="username"
                    autoFocus
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <PasswordField
                  id="login-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu"
                  autoComplete="current-password"
                />
              </div>

              <button
                type="submit"
                className={styles.btnPrimary}
                disabled={loading}
              >
                {loading ? "Đang đăng nhập..." : "Đăng nhập"}
              </button>

              <div className={styles.footerRow} style={{ marginTop: "14px" }}>
                <Link to="/forgot-password" className={styles.footerLink}>
                  Quên mật khẩu?
                </Link>
              </div>
            </form>

            <div className={styles.divider} />

            <div className={styles.footerRow}>
              <Link to="/register" className={styles.btnGreen}>
                Tạo tài khoản mới
              </Link>
            </div>
          </div>
        </div>
      </div>

      <NoticeModal
        isOpen={modal.isOpen}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        confirmText={modal.confirmText}
        cancelText={modal.cancelText}
        onClose={() => {
          if (modal.onConfirm) modal.onConfirm();
          else setModal((prev) => ({ ...prev, isOpen: false }));
        }}
      />
    </main>
  );
}
