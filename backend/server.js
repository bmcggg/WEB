require('dotenv').config({
    path: require('node:path').join(__dirname, '.env')
});

const { createServer } = require('node:http');
const createApp = require('./app');
const initDatabase = require('./config/database-init');
const { connectDB } = require('./config/database');
const { getJwtSecret } = require('./config/jwt');
const redis = require('./config/redis');
const attachVideoCalls = require('./videoCalls');
const { startStoryCleanup } = require('./utils/storyCleanup');

const app = createApp();
const PORT = Number(process.env.PORT || 5000);

async function startServer() {
    try {
        getJwtSecret();
        await initDatabase();
        await connectDB();
        await redis.connect();

        const server = createServer(app);
        attachVideoCalls(server);

        server.listen(PORT, () => {
            console.log(`Server running at: http://localhost:${PORT}`);
        });

        startStoryCleanup();
        return server;
    } catch (error) {
        console.error('Không thể khởi động server:', error);
        process.exit(1);
    }
}

startServer();
