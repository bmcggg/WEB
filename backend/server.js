require('dotenv').config({
    path: require('node:path').join(__dirname, '.env')
});

const createApp = require('./app');
const initDatabase = require('./config/database-init');
const { connectDB } = require('./config/database');

const redis = require('./config/redis');

const app = createApp();
const PORT = Number(process.env.PORT || 5000);

async function startServer() {
    try {
        await initDatabase();
        await connectDB();
        await redis.connect();
        app.listen(PORT, () => {
            console.log(`Server running at: http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error('Không thể khởi động server:', error);
        process.exit(1);
    }
}

startServer();
