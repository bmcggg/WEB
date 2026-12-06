import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { fetchAPI } from "../../services/api";
import NoticeModal from "../../components/NoticeModal";
import FellaLogo from "../../components/FellaLogo";
import PasswordField from "../../components/PasswordField";
import styles from "./auth.module.css";

export default function Register() {
  const [form, setForm] = useState({
    full_name: "",
    username: "",
    email: "",
    password: "",
  });
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState({
    isOpen: false,
    type: "info",
    title: "",
    message: "",
    confirmText: "Đóng",
    onConfirm: null,
  });
  const navigate = useNavigate();

  const update = (field) => (event) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (form.password.length < 6) {
      setModal({
        isOpen: true,
        type: "error",
        title: "Mật khẩu quá ngắn",
        message: "Mật khẩu phải có ít nhất 6 ký tự.",
        confirmText: "Đóng",
      });
      return;
    }

    if (form.password !== confirmPassword) {
      setModal({
        isOpen: true,
        type: "error",
        title: "Mật khẩu không khớp",
        message: "Mật khẩu xác nhận không trùng khớp.",
        confirmText: "Đóng",
      });
      return;
    }

    setLoading(true);

    try {
      const values = {
        full_name: form.full_name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
      };

      const res = await fetchAPI("/auth/register", {
        method: "POST",
        body: JSON.stringify(values),
      });

      setModal({
        isOpen: true,
        type: "success",
        title: "Đăng ký thành công",
        message: res.message || "Mã OTP đã được gửi về email của bạn.",
        confirmText: "Kích hoạt tài khoản",
        onConfirm: () => navigate(`/verify-otp?email=${encodeURIComponent(values.email)}`),
      });

      setTimeout(() => {
        navigate(`/verify-otp?email=${encodeURIComponent(values.email)}`);
      }, 1500);
    } catch (error) {
      setModal({
        isOpen: true,
        type: "error",
        title: "Đăng ký thất bại",
        message: error.message || "Đăng ký không thành công, vui lòng thử lại.",
        confirmText: "Đóng",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.authPage}>
      <div className={styles.splitLayout}>
        <div className={styles.formCol}>
          <div className={styles.authCard}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Đăng ký</h2>
              <p className={styles.cardSubtitle}>Nhanh chóng và dễ dàng.</p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className={styles.fieldGroup}>
                <div className={styles.inputWrapper}>
                  <input
                    id="register-fullname"
                    type="text"
                    className={`${styles.formInput} ${styles.formInputNoEye}`}
                    value={form.full_name}
                    onChange={update("full_name")}
                    placeholder="Họ và tên"
                    required
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <div className={styles.inputWrapper}>
                  <input
                    id="register-username"
                    type="text"
                    className={`${styles.formInput} ${styles.formInputNoEye}`}
                    value={form.username}
                    onChange={update("username")}
                    placeholder="Tên người dùng (username)"
                    required
                    autoComplete="username"
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <div className={styles.inputWrapper}>
                  <input
                    id="register-email"
                    type="email"
                    className={`${styles.formInput} ${styles.formInputNoEye}`}
                    value={form.email}
                    onChange={update("email")}
                    placeholder="Địa chỉ Email"
                    required
                    autoComplete="email"
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <PasswordField
                  id="register-password"
                  value={form.password}
                  onChange={update("password")}
                  placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                  autoComplete="new-password"
                  minLength={6}
                />
              </div>

              <div className={styles.fieldGroup}>
                <PasswordField
                  id="register-confirm-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  autoComplete="new-password"
                  minLength={6}
                />
              </div>

              <button
                type="submit"
                className={styles.btnGreen}
                style={{ width: "100%", marginTop: "4px", padding: "12px", fontSize: "16px" }}
                disabled={loading}
              >
                {loading ? "Đang đăng ký..." : "Đăng ký"}
              </button>
            </form>

            <div className={styles.divider} />

            <div className={styles.footerRow}>
              <Link to="/login" className={styles.footerLink}>
                Bạn đã có tài khoản? Đăng nhập
              </Link>
            </div>
          </div>
        </div>

        <div className={styles.brandCol}>
          <div className={styles.brandLogoWrapper}>
            <FellaLogo size={56} />
            <h1 className={styles.brandLogo}>Fella</h1>
          </div>
          <p className={styles.brandSlogan}>
            Fella giúp bạn kết nối và chia sẻ với những người thân yêu trong cuộc sống.
          </p>
        </div>
      </div>

      <NoticeModal
        isOpen={modal.isOpen}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        confirmText={modal.confirmText}
        onClose={() => {
          if (modal.onConfirm) modal.onConfirm();
          else setModal((prev) => ({ ...prev, isOpen: false }));
        }}
      />
    </main>
  );
}
