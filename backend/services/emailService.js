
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

async function sendOTP(email, otp) {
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
            subject: `${otp} là mã xác thực tài khoản Fella của bạn`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto; padding: 24px; border: 1px solid #e4e6eb; border-radius: 8px; background-color: #ffffff;">
                    <h2 style="color: #1877f2; text-align: center;">
                        Chào mừng bạn đến với Fella!
                    </h2>

                    <p style="color: #1c1e21; font-size: 15px;">
                        Xin chào,
                    </p>

                    <p style="color: #65676b; font-size: 14px;">
                        Bạn vừa đăng ký hoặc yêu cầu xác thực tài khoản Fella.
                        Dưới đây là mã OTP của bạn:
                    </p>

                    <div style="text-align: center; margin: 24px 0;">
                        <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1877f2; background: #e7f3ff; padding: 12px 24px; border-radius: 6px; display: inline-block;">
                            ${otp}
                        </span>
                    </div>

                    <p style="color: #65676b; font-size: 13px;">
                        Mã OTP có hiệu lực trong vòng <strong>5 phút</strong>.
                        Vui lòng không chia sẻ mã này cho bất kỳ ai.
                    </p>

                    <hr style="border: none; border-top: 1px solid #e4e6eb; margin: 20px 0;" />

                    <p style="color: #8a8d91; font-size: 12px; text-align: center;">
                        Nếu bạn không yêu cầu mã này, vui lòng bỏ qua email.
                    </p>
                </div>
            `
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

module.exports = { sendOTP };
