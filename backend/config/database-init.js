
const sql = require('mssql');
const bcrypt = require('bcrypt');
const fs = require('node:fs');
const path = require('node:path');
const { config } = require('./database');

async function tableExists(pool, name) {
    const result = await pool.request()
        .input('name', sql.NVarChar, `dbo.${name}`)
        .query(`SELECT OBJECT_ID(@name, 'U') AS id`);

    return result.recordset[0].id !== null;
}

async function ensureUserColumns(pool) {
    const columns = {
        is_verified: 'BIT NOT NULL DEFAULT 0',
        cover: 'NVARCHAR(MAX) NULL',
        birth_date: 'DATE NULL',
        hometown: 'NVARCHAR(150) NULL',
        workplace: 'NVARCHAR(150) NULL',
        deleted_at: 'DATETIME2 NULL'
    };

    for (const [name, definition] of Object.entries(columns)) {
        const result = await pool.request()
            .input('name', sql.NVarChar, name)
            .query(`
                SELECT COUNT(*) AS total
                FROM sys.columns
                WHERE object_id = OBJECT_ID('dbo.users')
                  AND name = @name
            `);

        if (!result.recordset[0].total) {
            await pool.request().query(`
                ALTER TABLE dbo.users
                ADD ${name} ${definition}
            `);
        }
    }
}

async function ensureStoriesColumns(pool) {
    if (!(await tableExists(pool, 'stories'))) return;

    const result = await pool.request()
        .input('name', sql.NVarChar, 'media_type')
        .query(`
            SELECT COUNT(*) AS total
            FROM sys.columns
            WHERE object_id = OBJECT_ID('dbo.stories')
              AND name = @name
        `);

    if (!result.recordset[0].total) {
        await pool.request().query(`
            ALTER TABLE dbo.stories
            ADD media_type NVARCHAR(20) NOT NULL
                CONSTRAINT DF_stories_media_type DEFAULT 'IMAGE'
        `);
    }
}

async function ensurePostColumns(pool) {
    if (!(await tableExists(pool, 'posts'))) return;

    const result = await pool.request()
        .input('name', sql.NVarChar, 'shared_from_id')
        .query(`
            SELECT COUNT(*) AS total
            FROM sys.columns
            WHERE object_id = OBJECT_ID('dbo.posts')
              AND name = @name
        `);

    if (!result.recordset[0].total) {
        await pool.request().query(`
            ALTER TABLE dbo.posts
            ADD shared_from_id INT NULL
        `);
    }
}

async function executeSchema(pool) {
    const schemaPath = path.join(__dirname, '../sql/schema.sql');

    if (!fs.existsSync(schemaPath)) {
        throw new Error('Không tìm thấy file schema.sql');
    }

    const schema = fs.readFileSync(schemaPath, 'utf8');

    if (!schema.trim()) {
        throw new Error('File schema.sql đang trống');
    }

    await pool.request().batch(schema);
}

async function checkGraphTables(pool) {
    const tables = {
        users: 'NODE',
        follows: 'EDGE',
        friends_with: 'EDGE'
    };

    for (const [name, expected] of Object.entries(tables)) {
        const result = await pool.request()
            .input('name', sql.NVarChar, name)
            .query(`
                SELECT is_node, is_edge
                FROM sys.tables
                WHERE name = @name
                  AND schema_id = SCHEMA_ID('dbo')
            `);

        const table = result.recordset[0];
        const actual = !table ? null :
            table.is_node ? 'NODE' :
            table.is_edge ? 'EDGE' : 'NORMAL';

    }
}

async function verifyRequiredTables(pool) {
    const required = [
        'story_views',
        'message_views',
        'friend_requests',
        'comment_media',
        'post_media',
        'notifications'
    ];
}

// Tạo tài khoản admin khi có ADMIN_PASSWORD trong .env (bỏ qua nếu đã tồn tại)
async function ensureAdminAccount(pool) {
    const password = process.env.ADMIN_PASSWORD;
    if (!password) return;

    const hashedPassword = await bcrypt.hash(password, 10);

    await pool.request()
        .input('password', sql.NVarChar, hashedPassword)
        .query(`
            IF NOT EXISTS (
                SELECT 1 FROM dbo.users
                WHERE username = 'admin' OR email = 'admin@fella.local'
            )
            INSERT INTO dbo.users (username, email, password, full_name, role, is_verified)
            VALUES ('admin', 'admin@fella.local', @password, N'Quản trị viên', 'ADMIN', 1)
        `);
}

async function initDatabase() {
    let masterPool;
    let appPool;

    try {
        const dbName = config.database;

        if (!dbName) {
            throw new Error('DB_DATABASE chưa được cấu hình');
        }

        masterPool = await new sql.ConnectionPool({
            ...config,
            database: 'master'
        }).connect();

        const result = await masterPool.request()
            .input('name', sql.NVarChar, dbName)
            .query('SELECT name FROM sys.databases WHERE name = @name');

        if (!result.recordset.length) {
            const safeName = dbName.replace(/]/g, ']]');

            await masterPool.request().query(
                `CREATE DATABASE [${safeName}]`
            );
        }

        await masterPool.close();
        masterPool = null;

        appPool = await new sql.ConnectionPool(config).connect();
        await ensureStoriesColumns(appPool);
        await ensurePostColumns(appPool);
        await executeSchema(appPool);

        if (await tableExists(appPool, 'users')) {
            await ensureUserColumns(appPool);
            await ensureAdminAccount(appPool);
        }

        await checkGraphTables(appPool);
        await verifyRequiredTables(appPool);

    } catch (error) {
        console.error('Lỗi khởi tạo database:', error.message);
        throw error;

    } finally {
        if (masterPool) await masterPool.close();
        if (appPool) await appPool.close();
    }
}

module.exports = initDatabase;
