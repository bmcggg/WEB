-- Bảng 1: USERS (GRAPH NODE TABLE)
CREATE TABLE users (
    id INT IDENTITY(1,1) PRIMARY KEY,
    username NVARCHAR(50) NOT NULL UNIQUE,
    email NVARCHAR(100) NOT NULL UNIQUE,
    password NVARCHAR(255) NOT NULL,
    full_name NVARCHAR(100) NOT NULL,
    avatar NVARCHAR(MAX),
    cover NVARCHAR(MAX),
    bio NVARCHAR(MAX),
    role NVARCHAR(20) CHECK(role IN ('ADMIN', 'USER')) DEFAULT 'USER',
    is_verified BIT DEFAULT 0,
    deleted_at DATETIME2 NULL,
    created_at DATETIME2 DEFAULT GETDATE()
) AS NODE;

-- Bảng 2: POSTS
CREATE TABLE posts (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL,
    content NVARCHAR(MAX),
    shared_from_id INT NULL,
    privacy NVARCHAR(20) CHECK(privacy IN ('PUBLIC', 'FRIENDS', 'PRIVATE')) DEFAULT 'PUBLIC',
    created_at DATETIME2 DEFAULT GETDATE(),
    updated_at DATETIME2 DEFAULT GETDATE(),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Bảng 3: COMMENTS
CREATE TABLE comments (
    id INT IDENTITY(1,1) PRIMARY KEY,
    post_id INT NOT NULL,
    user_id INT NOT NULL,
    content NVARCHAR(MAX) NOT NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE NO ACTION
);

-- Bảng 4: REACTIONS
CREATE TABLE reactions (
    user_id INT NOT NULL,
    post_id INT NOT NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    type NVARCHAR(20) CHECK(type IN ('LIKE','HEART','SAD','ANGRY','LAUGH')) DEFAULT 'LIKE',
    PRIMARY KEY (user_id, post_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE NO ACTION
);

-- Bảng 5: FOLLOWS (GRAPH EDGE TABLE)
CREATE TABLE follows (
    created_at DATETIME2 DEFAULT GETDATE()
) AS EDGE;

-- Bảng 5.1: FRIENDS_WITH (GRAPH EDGE TABLE)
CREATE TABLE friends_with (
    since DATETIME2 DEFAULT GETDATE()
) AS EDGE;

-- Bảng 5.2: FRIEND_REQUESTS (TIẾN TRÌNH LỜI MỜI KẾT BẠN)
CREATE TABLE friend_requests (
    id INT IDENTITY(1,1) PRIMARY KEY,
    requester_id INT NOT NULL,
    receiver_id INT NOT NULL,
    status NVARCHAR(20) NOT NULL CHECK(status IN ('PENDING', 'ACCEPTED', 'REJECTED')),
    created_at DATETIME2 DEFAULT GETDATE(),
    updated_at DATETIME2 DEFAULT GETDATE(),
    CHECK (requester_id <> receiver_id),
    CONSTRAINT UQ_friend_req_dir UNIQUE (requester_id, receiver_id),
    FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE NO ACTION
);

-- Bảng 6: SHARES
CREATE TABLE shares (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL,
    media_type NVARCHAR(20) NOT NULL DEFAULT 'IMAGE' CHECK (media_type IN ('IMAGE', 'VIDEO')),
    media_url NVARCHAR(MAX) NOT NULL,
    expires_at DATETIME2 NOT NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Bảng 7: CONVERSATIONS
CREATE TABLE conversations (
    id INT IDENTITY(1,1) PRIMARY KEY,
    type NVARCHAR(20) NOT NULL CHECK(type IN ('DIRECT', 'GROUP')),
    name NVARCHAR(255),
    created_at DATETIME2 DEFAULT GETDATE(),
    CHECK ((type = 'DIRECT' AND name IS NULL) OR (type = 'GROUP' AND name IS NOT NULL))
);

-- Bảng 8: CONVERSATION_MEMBERS
CREATE TABLE conversation_members (
    conversation_id INT NOT NULL,
    user_id INT NOT NULL,
    joined_at DATETIME2 DEFAULT GETDATE(),
    PRIMARY KEY (conversation_id, user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

-- Bảng 9: MESSAGES
CREATE TABLE messages (
    id INT IDENTITY(1,1) PRIMARY KEY,
    sender_id INT NOT NULL,
    conversation_id INT NOT NULL,
    parent_message_id INT NULL,
    content NVARCHAR(MAX),
    sent_at DATETIME2 DEFAULT GETDATE(),
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_message_id) REFERENCES messages(id)
);

-- Bảng 10: MESSAGE_READS
CREATE TABLE message_reads (
    user_id INT NOT NULL,
    message_id INT NOT NULL,
    read_at DATETIME2 DEFAULT GETDATE(),
    PRIMARY KEY (user_id, message_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE NO ACTION
);

-- Bảng 11: MESSAGE_MEDIA
CREATE TABLE message_media (
    id INT IDENTITY(1,1) PRIMARY KEY,
    message_id INT NOT NULL,
    media_url NVARCHAR(MAX) NOT NULL,
    media_type NVARCHAR(20) NOT NULL CHECK(media_type IN ('IMAGE', 'VIDEO', 'AUDIO','FILE')),
    display_order INT DEFAULT 0,
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

-- Bảng 3: COMMENTS
CREATE TABLE comments (
    id INT IDENTITY(1,1) PRIMARY KEY,
    post_id INT NOT NULL,
    user_id INT NOT NULL,
    parent_comment_id INT NULL,
    content NVARCHAR(MAX) NOT NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE NO ACTION,
    FOREIGN KEY (parent_comment_id) REFERENCES comments(id)
);

-- Bảng 13: COMMENT_MEDIA
CREATE TABLE comment_media (
    id INT IDENTITY(1,1) PRIMARY KEY,
    comment_id INT NOT NULL,
    media_url NVARCHAR(MAX) NOT NULL,
    media_type NVARCHAR(20) NOT NULL CHECK(media_type IN ('IMAGE', 'VIDEO', 'AUDIO','FILE')),
    display_order INT DEFAULT 0,
    FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE CASCADE
);

-- Bảng 12: POST_MEDIA
CREATE TABLE post_media (
    id INT IDENTITY(1,1) PRIMARY KEY,
    post_id INT NOT NULL,
    media_url NVARCHAR(MAX) NOT NULL,
    media_type NVARCHAR(20) NOT NULL CHECK(media_type IN ('IMAGE', 'VIDEO', 'AUDIO','FILE')),
    display_order INT DEFAULT 0,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
);

-- Bảng 4: REACTIONS (đặt sau posts/comments/messages/stories để khóa ngoại hợp lệ)
CREATE TABLE reactions (
    reaction_id INT PRIMARY KEY IDENTITY(1,1),
    user_id INT NOT NULL,
    post_id INT,
    comment_id INT,
    message_id INT,
    story_id INT,
    created_at DATETIME2 DEFAULT GETDATE(),
    type NVARCHAR(20),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE NO ACTION,
    FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE NO ACTION,
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE NO ACTION,
    FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE NO ACTION
);

-- Bảng 5: FOLLOWS
CREATE TABLE follows (
    follower_id INT NOT NULL,
    following_id INT NOT NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    PRIMARY KEY (follower_id, following_id),
    CHECK (follower_id <> following_id),
    FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE NO ACTION
);

-- Bảng 6: SHARES
CREATE TABLE shares (
    id INT IDENTITY(1,1) PRIMARY KEY,
    post_id INT NOT NULL,
    user_id INT NOT NULL,
    caption NVARCHAR(MAX),
    created_at DATETIME2 DEFAULT GETDATE(),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE NO ACTION
);

-- Bảng 14: NOTIFICATIONS
CREATE TABLE notifications (
    id INT IDENTITY(1,1) PRIMARY KEY,
    type NVARCHAR(20) CHECK(type IN ('REACTED','COMMENTED','FOLLOWED','MESSAGED','FRIEND_REQUEST','FRIEND_ACCEPTED')) NOT NULL,
    sender_id INT NOT NULL,
    receiver_id INT NOT NULL,
    post_id INT,
    comment_id INT,
    message_id INT,
    is_read INT DEFAULT 0,
    created_at DATETIME2 DEFAULT GETDATE(),
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE NO ACTION,
    FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE NO ACTION,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE NO ACTION,
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE NO ACTION
);

CREATE INDEX idx_notifications_receiver ON notifications(receiver_id);

-- Bảng 16: SAVED_POSTS
CREATE TABLE saved_posts (
    user_id INT NOT NULL,
    post_id INT NOT NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    PRIMARY KEY (user_id, post_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE NO ACTION
);

-- Index phục vụ truy vấn danh sách Story chưa hết hạn
CREATE INDEX IX_stories_expires_at_user_id ON stories (expires_at, user_id) INCLUDE (media_type, created_at);

-- Bảng 17: STORY_VIEWS
CREATE TABLE story_views (
    id INT IDENTITY(1,1) PRIMARY KEY,
    story_id INT NOT NULL,
    user_id INT NOT NULL,
    viewed_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE NO ACTION,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE NO ACTION,
    UNIQUE (story_id, user_id)
);

-- Bảng 18: MESSAGE_VIEWS
CREATE TABLE message_views (
    id INT IDENTITY(1,1) PRIMARY KEY,
    message_id INT NOT NULL,
    user_id INT NOT NULL,
    viewed_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE NO ACTION,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE NO ACTION,
    UNIQUE (message_id, user_id)
);
