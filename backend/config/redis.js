
const Redis = require('ioredis');

const redis = new Redis({
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false
});

redis.on('connect', () => {
    console.log('✅ Đã kết nối Redis');
});

redis.on('ready', () => {
    console.log('✅ Redis sẵn sàng nhận lệnh');
});

redis.on('error', (err) => {
    console.error('❌ Lỗi Redis:', err.message);
});

redis.on('close', () => {
    console.log('⚠️ Kết nối Redis đã đóng');
});

redis.on('reconnecting', () => {
    console.log('🔄 Đang thử kết nối lại Redis...');
});

module.exports = redis;
