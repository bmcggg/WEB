const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

function buildOtpEmailHtml({ heading, description, otp, expireMinutes = 5 }) {
    return `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto; padding: 24px; border: 1px solid #e4e6eb; border-radius: 8px; background-color: #ffffff;">
            <h2 style="color: #1877f2; text-align: center;">
                ${heading}
            </h2>

            <p style="color: #1c1e21; font-size: 15px;">
                Xin chào,
            </p>

            <p style="color: #65676b; font-size: 14px;">
                ${description}
            </p>

            <div style="text-align: center; margin: 24px 0;">
                <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1877f2; background: #e7f3ff; padding: 12px 24px; border-radius: 6px; display: inline-block;">
                    ${otp}
                </span>
            </div>

            <p style="color: #65676b; font-size: 13px;">
                Mã OTP có hiệu lực trong vòng <strong>${expireMinutes} phút</strong>.
                Vui lòng không chia sẻ mã này cho bất kỳ ai.
            </p>

            <hr style="border: none; border-top: 1px solid #e4e6eb; margin: 20px 0;" />

            <p style="color: #8a8d91; font-size: 12px; text-align: center;">
                Nếu bạn không yêu cầu mã này, vui lòng bỏ qua email.
            </p>
        </div>
    `;
}

async function sendOtpEmail({ email, otp, subject, heading, description, expireMinutes = 5 }) {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        throw new Error('Thiếu SMTP_USER hoặc SMTP_PASS trong .env');
    }

    if (!email || !otp) {
        throw new Error('Thiếu email hoặc mã OTP');
    }

    try {
        const info = await transporter.sendMail({
            from: `"Fella" <${process.env.SMTP_USER}>`,
            to: email,
            subject,
            html: buildOtpEmailHtml({ heading, description, otp, expireMinutes })
        });

        console.log('[SMTP] Gửi email thành công:', info.messageId);
        return info;
    } catch (error) {
        console.error('[SMTP] Gửi email thất bại:', {
            code: error.code,
            response: error.response,
            message: error.message
        });
        throw error;
    }
}

async function sendOTP(email, otp) {
    return sendOtpEmail({
        email,
        otp,
        subject: `${otp} là mã xác thực tài khoản Fella của bạn`,
        heading: 'Chào mừng bạn đến với Fella!',
        description: 'Bạn vừa đăng ký hoặc yêu cầu xác thực tài khoản Fella. Dưới đây là mã OTP của bạn:',
        expireMinutes: 5
    });
}

async function sendResetPasswordOTP(email, otp) {
    return sendOtpEmail({
        email,
        otp,
        subject: `${otp} là mã đặt lại mật khẩu Fella của bạn`,
        heading: 'Đặt lại mật khẩu Fella',
        description: 'Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản Fella. Dưới đây là mã OTP xác nhận của bạn:',
        expireMinutes: 5
    });
}

module.exports = { sendOTP, sendResetPasswordOTP };
