
const sql = require('mssql');

const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER || 'localhost',
    database: process.env.DB_DATABASE || 'fella_db',
    port: Number(process.env.DB_PORT || 1433),

    options: {
        encrypt: process.env.DB_ENCRYPT === 'true',
        trustServerCertificate:
            process.env.DB_TRUST_CERTIFICATE !== 'false',
        instanceName: process.env.DB_INSTANCE || undefined
    },

    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

let poolPromise = null;

async function connectDB() {
    try {
        if (sql.connected) {
            return sql;
        }

        if (!poolPromise) {
            poolPromise = sql.connect(config).catch(error => {
                poolPromise = null;
                throw error;
            });
        }

        await poolPromise;
        return sql;
    } catch (error) {
        console.error('Lỗi kết nối CSDL:', error.message);
        throw error;
    }
}

function getPool() {
    return poolPromise;
}

module.exports = {
    sql,
    config,
    connectDB,
    getPool
};
