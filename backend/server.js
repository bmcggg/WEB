require('dotenv').config({
    path: require('node:path').join(__dirname, '.env')
});

const createApp = require('./app');
const { connectDB } = require('./config/database');
const initDatabase = require('./config/database-init');
const redis = require('./config/redis');

const app = createApp();
const PORT = Number(process.env.PORT || 5000);

async function startServer() {
    try {
        // Khởi tạo database
        await initDatabase();
        await connectDB();

        console.log('✅ Database đã kết nối thành công');

        // Chờ Redis sẵn sàng trước khi nhận request
        await redis.connect();

        console.log('✅ Redis đã kết nối thành công');

        // Khởi động Express đúng một lần
        app.listen(PORT, () => {
            console.log(`Server running at: http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error('❌ Không thể khởi động server:', error);
        process.exit(1);
    }
}

startServer();
