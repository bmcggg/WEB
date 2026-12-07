import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchAPI } from '../../services/api';
import { useCountdown } from '../../hooks/useCountdown';
import NoticeModal from '../../components/NoticeModal';
import FellaLogo from '../../components/FellaLogo';
import PasswordField from '../../components/PasswordField';
import styles from './auth.module.css';

const STEPS = {
  EMAIL: 'email',
  OTP: 'otp',
  NEW_PASSWORD: 'new_password',
};

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState(STEPS.EMAIL);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const { countdown, startCountdown } = useCountdown(0);

  const [modal, setModal] = useState({
    isOpen: false,
    type: 'info',
    title: '',
    message: '',
    confirmText: 'Đóng',
    onConfirm: null,
  });

  const isEmailLocked = step !== STEPS.EMAIL;

  const showErrorModal = (title, message) => {
    setModal({
      isOpen: true,
      type: 'error',
      title,
      message,
      confirmText: 'Đóng',
      onConfirm: null,
    });
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (isEmailLocked) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      showErrorModal('Thiếu email', 'Vui lòng nhập địa chỉ email đã đăng ký.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetchAPI('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const confirmedEmail = res.email || trimmedEmail;
      setEmail(confirmedEmail);
      setStep(STEPS.OTP);
      startCountdown(60);
      setModal({
        isOpen: true,
        type: 'success',
        title: 'Đã gửi mã OTP',
        message: `Mã OTP 6 chữ số đã được gửi tới ${confirmedEmail}.`,
        confirmText: 'OK',
        onConfirm: null,
      });
    } catch (err) {
      showErrorModal('Không thể gửi mã OTP', err.message || 'Vui lòng kiểm tra lại email.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0 || resending) return;
    setResending(true);
    try {
      await fetchAPI('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      startCountdown(60);
      setModal({
        isOpen: true,
        type: 'success',
        title: 'Đã gửi lại mã OTP',
        message: 'Mã OTP mới đã được gửi vào email của bạn.',
        confirmText: 'OK',
        onConfirm: null,
      });
    } catch (err) {
      showErrorModal('Gửi lại mã thất bại', err.message || 'Không thể gửi lại mã OTP.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (otp.trim().length !== 6) {
      showErrorModal('Mã OTP không hợp lệ', 'Mã OTP phải có đúng 6 chữ số.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetchAPI('/auth/verify-reset-otp', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), otp: otp.trim() }),
      });
      setResetToken(res.reset_token);
      setModal({
        isOpen: true,
        type: 'success',
        title: 'Xác thực OTP thành công',
        message: res.message || 'Mã OTP hợp lệ. Vui lòng nhập mật khẩu mới.',
        confirmText: 'Tiếp tục',
        onConfirm: () => {
          setModal((prev) => ({ ...prev, isOpen: false }));
          setStep(STEPS.NEW_PASSWORD);
        },
      });
    } catch (err) {
      showErrorModal('Xác thực OTP thất bại', err.message || 'Mã OTP không chính xác hoặc đã hết hạn.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showErrorModal('Mật khẩu quá ngắn', 'Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showErrorModal('Mật khẩu không khớp', 'Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetchAPI('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          reset_token: resetToken,
          new_password: newPassword,
        }),
      });

      setModal({
        isOpen: true,
        type: 'success',
        title: 'Đặt lại mật khẩu thành công',
        message: res.message || 'Bạn có thể đăng nhập bằng mật khẩu mới ngay.',
        confirmText: 'Đăng nhập',
        onConfirm: () => navigate('/login'),
      });
    } catch (err) {
      showErrorModal('Đặt lại mật khẩu thất bại', err.message || 'Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.authPage}>
      <div className={styles.centeredCardWrapper}>
        <div className={styles.authCard}>
          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <FellaLogo size={38} />
              <span style={{ fontSize: '28px', fontWeight: 800, color: '#1877f2', letterSpacing: '-0.5px' }}>
                Fella
              </span>
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#1c1e21', marginBottom: '6px' }}>
              Quên mật khẩu
            </h2>
            <p style={{ fontSize: '14px', color: '#606770', lineHeight: '1.4' }}>
              {step === STEPS.EMAIL && 'Nhập email đã đăng ký để nhận mã OTP đặt lại mật khẩu.'}
              {step === STEPS.OTP && 'Nhập mã OTP 6 chữ số đã được gửi tới email của bạn.'}
              {step === STEPS.NEW_PASSWORD && 'Nhập mật khẩu mới cho tài khoản của bạn.'}
            </p>
          </div>

          <form onSubmit={handleSendOtp}>
            <div className={styles.fieldGroup}>
              <input
                id="forgot-email"
                type="email"
                className={`${styles.formInput} ${styles.formInputNoEye}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Địa chỉ email"
                disabled={isEmailLocked}
                readOnly={isEmailLocked}
                style={
                  isEmailLocked
                    ? { backgroundColor: '#f0f2f5', color: '#65676b', cursor: 'not-allowed' }
                    : undefined
                }
                required
                autoComplete="email"
                autoFocus={!isEmailLocked}
              />
            </div>

            {step === STEPS.EMAIL && (
              <button type="submit" className={styles.btnPrimary} disabled={loading}>
                {loading ? 'Đang gửi mã...' : 'OK'}
              </button>
            )}
          </form>

          {step === STEPS.OTP && (
            <form onSubmit={handleVerifyOtp} style={{ marginTop: '14px' }}>
              <input
                id="forgot-otp"
                type="text"
                maxLength={6}
                className={styles.otpBox}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="••••••"
                required
                autoFocus
              />
              <button
                type="submit"
                className={styles.btnPrimaryAuth}
                disabled={loading || otp.length < 6}
              >
                {loading ? 'Đang xác thực...' : 'Xác nhận mã OTP'}
              </button>
              <div style={{ textAlign: 'center', marginTop: '14px' }}>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={countdown > 0 || resending}
                  className={styles.resendBtn}
                  style={{
                    color: countdown > 0 ? '#8a8d91' : '#1877f2',
                    cursor: countdown > 0 ? 'default' : 'pointer',
                  }}
                >
                  {resending
                    ? 'Đang gửi lại...'
                    : countdown > 0
                    ? `Gửi lại mã sau ${countdown}s`
                    : 'Gửi lại mã OTP'}
                </button>
              </div>
            </form>
          )}

          {step === STEPS.NEW_PASSWORD && (
            <form onSubmit={handleResetPassword} style={{ marginTop: '14px' }}>
              <div className={styles.fieldGroup}>
                <PasswordField
                  id="forgot-new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu mới (ít nhất 6 ký tự)"
                  autoComplete="new-password"
                  minLength={6}
                />
              </div>
              <div className={styles.fieldGroup}>
                <PasswordField
                  id="forgot-confirm-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Xác nhận mật khẩu mới"
                  autoComplete="new-password"
                  minLength={6}
                />
              </div>
              <button type="submit" className={styles.btnPrimary} disabled={loading}>
                {loading ? 'Đang lưu...' : 'Lưu mật khẩu mới'}
              </button>
            </form>
          )}

          <div className={styles.divider} />

          <div className={styles.footerRow}>
            <Link to="/login" className={styles.footerLink}>
              Quay lại đăng nhập
            </Link>
          </div>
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
