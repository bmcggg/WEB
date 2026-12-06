
/* =========================================================
   FELLA DATABASE SCHEMA
   Microsoft SQL Server
   Supports SQL Server Graph NODE / EDGE
   ========================================================= */


/* =========================================================
   1. USERS - GRAPH NODE
   ========================================================= */

IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        username NVARCHAR(50) NOT NULL UNIQUE,
        email NVARCHAR(100) NOT NULL UNIQUE,
        password NVARCHAR(255) NOT NULL,
        full_name NVARCHAR(100) NOT NULL,
        avatar NVARCHAR(MAX) NULL,
        cover NVARCHAR(MAX) NULL,
        bio NVARCHAR(MAX) NULL,
        birth_date DATE NULL,
        hometown NVARCHAR(150) NULL,
        workplace NVARCHAR(150) NULL,

        role NVARCHAR(20) NOT NULL
            CONSTRAINT DF_users_role DEFAULT 'USER',

        is_verified BIT NOT NULL
            CONSTRAINT DF_users_is_verified DEFAULT 0,

        deleted_at DATETIME2 NULL,

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_users_created_at DEFAULT GETDATE(),

        CONSTRAINT CK_users_role
            CHECK (role IN ('ADMIN', 'USER'))
    ) AS NODE;
END;


/* =========================================================
   2. POSTS
   ========================================================= */

IF OBJECT_ID(N'dbo.posts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.posts (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL,
        content NVARCHAR(MAX) NULL,

        shared_from_id INT NULL,

        privacy NVARCHAR(20) NOT NULL
            CONSTRAINT DF_posts_privacy DEFAULT 'PUBLIC',

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_posts_created_at DEFAULT GETDATE(),

        updated_at DATETIME2 NOT NULL
            CONSTRAINT DF_posts_updated_at DEFAULT GETDATE(),

        CONSTRAINT CK_posts_privacy
            CHECK (privacy IN ('PUBLIC', 'FRIENDS', 'PRIVATE')),

        CONSTRAINT FK_posts_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_posts_shared_from
            FOREIGN KEY (shared_from_id)
            REFERENCES dbo.posts(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   3. COMMENTS
   Supports nested comments through parent_comment_id.
   ========================================================= */

IF OBJECT_ID(N'dbo.comments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.comments (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        post_id INT NOT NULL,
        user_id INT NOT NULL,
        parent_comment_id INT NULL,
        content NVARCHAR(MAX) NOT NULL,

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_comments_created_at DEFAULT GETDATE(),

        CONSTRAINT FK_comments_post
            FOREIGN KEY (post_id)
            REFERENCES dbo.posts(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_comments_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_comments_parent
            FOREIGN KEY (parent_comment_id)
            REFERENCES dbo.comments(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   4. POST_MEDIA
   ========================================================= */

IF OBJECT_ID(N'dbo.post_media', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.post_media (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        post_id INT NOT NULL,
        media_url NVARCHAR(MAX) NOT NULL,

        media_type NVARCHAR(20) NOT NULL,

        display_order INT NOT NULL
            CONSTRAINT DF_post_media_display_order DEFAULT 0,

        CONSTRAINT CK_post_media_type
            CHECK (media_type IN ('IMAGE', 'VIDEO', 'AUDIO', 'FILE')),

        CONSTRAINT FK_post_media_post
            FOREIGN KEY (post_id)
            REFERENCES dbo.posts(id)
            ON DELETE CASCADE
    );
END;


/* =========================================================
   5. COMMENT_MEDIA
   ========================================================= */

IF OBJECT_ID(N'dbo.comment_media', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.comment_media (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        comment_id INT NOT NULL,
        media_url NVARCHAR(MAX) NOT NULL,

        media_type NVARCHAR(20) NOT NULL,

        display_order INT NOT NULL
            CONSTRAINT DF_comment_media_display_order DEFAULT 0,

        CONSTRAINT CK_comment_media_type
            CHECK (media_type IN ('IMAGE', 'VIDEO', 'AUDIO', 'FILE')),

        CONSTRAINT FK_comment_media_comment
            FOREIGN KEY (comment_id)
            REFERENCES dbo.comments(id)
            ON DELETE CASCADE
    );
END;


/* =========================================================
   6. FOLLOWS - GRAPH EDGE
   ========================================================= */

IF OBJECT_ID(N'dbo.follows', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.follows (
        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_follows_created_at DEFAULT GETDATE()
    ) AS EDGE;
END;


/* =========================================================
   7. FRIENDS_WITH - GRAPH EDGE
   ========================================================= */

IF OBJECT_ID(N'dbo.friends_with', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.friends_with (
        since DATETIME2 NOT NULL
            CONSTRAINT DF_friends_with_since DEFAULT GETDATE()
    ) AS EDGE;
END;


/* =========================================================
   8. FRIEND_REQUESTS
   ========================================================= */

IF OBJECT_ID(N'dbo.friend_requests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.friend_requests (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        requester_id INT NOT NULL,
        receiver_id INT NOT NULL,

        status NVARCHAR(20) NOT NULL
            CONSTRAINT DF_friend_requests_status DEFAULT 'PENDING',

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_friend_requests_created_at DEFAULT GETDATE(),

        updated_at DATETIME2 NOT NULL
            CONSTRAINT DF_friend_requests_updated_at DEFAULT GETDATE(),

        CONSTRAINT CK_friend_requests_status
            CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED')),

        CONSTRAINT CK_friend_requests_different_users
            CHECK (requester_id <> receiver_id),

        CONSTRAINT UQ_friend_req_dir
            UNIQUE (requester_id, receiver_id),

        CONSTRAINT FK_friend_requests_requester
            FOREIGN KEY (requester_id)
            REFERENCES dbo.users(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_friend_requests_receiver
            FOREIGN KEY (receiver_id)
            REFERENCES dbo.users(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   9. CONVERSATIONS
   ========================================================= */

IF OBJECT_ID(N'dbo.conversations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.conversations (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,

        type NVARCHAR(20) NOT NULL,

        name NVARCHAR(255) NULL,

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_conversations_created_at DEFAULT GETDATE(),

        CONSTRAINT CK_conversations_type
            CHECK (type IN ('DIRECT', 'GROUP')),

        CONSTRAINT CK_conversations_name
            CHECK (
                (type = 'DIRECT' AND name IS NULL)
                OR
                (type = 'GROUP' AND name IS NOT NULL)
            )
    );
END;


/* =========================================================
   10. CONVERSATION_MEMBERS
   ========================================================= */

IF OBJECT_ID(N'dbo.conversation_members', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.conversation_members (
        conversation_id INT NOT NULL,
        user_id INT NOT NULL,

        joined_at DATETIME2 NOT NULL
            CONSTRAINT DF_conversation_members_joined_at DEFAULT GETDATE(),

        CONSTRAINT PK_conversation_members
            PRIMARY KEY (conversation_id, user_id),

        CONSTRAINT FK_conversation_members_conversation
            FOREIGN KEY (conversation_id)
            REFERENCES dbo.conversations(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_conversation_members_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE CASCADE
    );
END;


/* =========================================================
   11. MESSAGES
   ========================================================= */

IF OBJECT_ID(N'dbo.messages', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.messages (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        sender_id INT NOT NULL,
        conversation_id INT NOT NULL,
        parent_message_id INT NULL,
        content NVARCHAR(MAX) NULL,

        sent_at DATETIME2 NOT NULL
            CONSTRAINT DF_messages_sent_at DEFAULT GETDATE(),

        CONSTRAINT FK_messages_sender
            FOREIGN KEY (sender_id)
            REFERENCES dbo.users(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_messages_conversation
            FOREIGN KEY (conversation_id)
            REFERENCES dbo.conversations(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_messages_parent
            FOREIGN KEY (parent_message_id)
            REFERENCES dbo.messages(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   12. MESSAGE_READS
   ========================================================= */

IF OBJECT_ID(N'dbo.message_reads', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.message_reads (
        user_id INT NOT NULL,
        message_id INT NOT NULL,

        read_at DATETIME2 NOT NULL
            CONSTRAINT DF_message_reads_read_at DEFAULT GETDATE(),

        CONSTRAINT PK_message_reads
            PRIMARY KEY (user_id, message_id),

        CONSTRAINT FK_message_reads_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_message_reads_message
            FOREIGN KEY (message_id)
            REFERENCES dbo.messages(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   13. MESSAGE_MEDIA
   ========================================================= */

IF OBJECT_ID(N'dbo.message_media', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.message_media (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        message_id INT NOT NULL,
        media_url NVARCHAR(MAX) NOT NULL,

        media_type NVARCHAR(20) NOT NULL,

        display_order INT NOT NULL
            CONSTRAINT DF_message_media_display_order DEFAULT 0,

        CONSTRAINT CK_message_media_type
            CHECK (media_type IN ('IMAGE', 'VIDEO', 'AUDIO', 'FILE')),

        CONSTRAINT FK_message_media_message
            FOREIGN KEY (message_id)
            REFERENCES dbo.messages(id)
            ON DELETE CASCADE
    );
END;


/* =========================================================
   14. STORIES
   Inferred from the original expiring-media shares definition.
   ========================================================= */

IF OBJECT_ID(N'dbo.stories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.stories (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL,

        media_type NVARCHAR(20) NOT NULL
            CONSTRAINT DF_stories_media_type DEFAULT 'IMAGE',

        media_url NVARCHAR(MAX) NOT NULL,
        expires_at DATETIME2 NOT NULL,

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_stories_created_at DEFAULT GETDATE(),

        CONSTRAINT CK_stories_media_type
            CHECK (media_type IN ('IMAGE', 'VIDEO')),

        CONSTRAINT FK_stories_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE CASCADE
    );
END;


/* =========================================================
   15. SHARES
   Sharing an existing post.
   ========================================================= */

IF OBJECT_ID(N'dbo.shares', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.shares (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        post_id INT NOT NULL,
        user_id INT NOT NULL,
        caption NVARCHAR(MAX) NULL,

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_shares_created_at DEFAULT GETDATE(),

        CONSTRAINT FK_shares_post
            FOREIGN KEY (post_id)
            REFERENCES dbo.posts(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_shares_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   16. REACTIONS
   One reaction per user per target.
   Target: post OR comment OR message OR story.
   ========================================================= */

IF OBJECT_ID(N'dbo.reactions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.reactions (
        reaction_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL,

        post_id INT NULL,
        comment_id INT NULL,
        message_id INT NULL,
        story_id INT NULL,

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_reactions_created_at DEFAULT GETDATE(),

        type NVARCHAR(20) NOT NULL
            CONSTRAINT DF_reactions_type DEFAULT 'LIKE',

        CONSTRAINT CK_reactions_type
            CHECK (type IN ('LIKE', 'HEART', 'SAD', 'ANGRY', 'LAUGH', 'WOW')),

        CONSTRAINT CK_reactions_exactly_one_target
            CHECK (
                (CASE WHEN post_id IS NOT NULL THEN 1 ELSE 0 END) +
                (CASE WHEN comment_id IS NOT NULL THEN 1 ELSE 0 END) +
                (CASE WHEN message_id IS NOT NULL THEN 1 ELSE 0 END) +
                (CASE WHEN story_id IS NOT NULL THEN 1 ELSE 0 END)
                = 1
            ),

        CONSTRAINT FK_reactions_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_reactions_post
            FOREIGN KEY (post_id)
            REFERENCES dbo.posts(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_reactions_comment
            FOREIGN KEY (comment_id)
            REFERENCES dbo.comments(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_reactions_message
            FOREIGN KEY (message_id)
            REFERENCES dbo.messages(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_reactions_story
            FOREIGN KEY (story_id)
            REFERENCES dbo.stories(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   17. NOTIFICATIONS
   ========================================================= */

IF OBJECT_ID(N'dbo.notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.notifications (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,

        type NVARCHAR(30) NOT NULL,

        sender_id INT NOT NULL,
        receiver_id INT NOT NULL,

        post_id INT NULL,
        comment_id INT NULL,
        message_id INT NULL,

        is_read BIT NOT NULL
            CONSTRAINT DF_notifications_is_read DEFAULT 0,

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_notifications_created_at DEFAULT GETDATE(),

        CONSTRAINT CK_notifications_type
            CHECK (
                type IN (
                    'REACTED',
                    'COMMENTED',
                    'FOLLOWED',
                    'MESSAGED',
                    'FRIEND_REQUEST',
                    'FRIEND_ACCEPTED',
                    'POSTED',
                    'SHARED'
                )
            ),

        CONSTRAINT FK_notifications_sender
            FOREIGN KEY (sender_id)
            REFERENCES dbo.users(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_notifications_receiver
            FOREIGN KEY (receiver_id)
            REFERENCES dbo.users(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_notifications_post
            FOREIGN KEY (post_id)
            REFERENCES dbo.posts(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_notifications_comment
            FOREIGN KEY (comment_id)
            REFERENCES dbo.comments(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_notifications_message
            FOREIGN KEY (message_id)
            REFERENCES dbo.messages(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   18. SAVED_POSTS
   ========================================================= */

IF OBJECT_ID(N'dbo.saved_posts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.saved_posts (
        user_id INT NOT NULL,
        post_id INT NOT NULL,

        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_saved_posts_created_at DEFAULT GETDATE(),

        CONSTRAINT PK_saved_posts
            PRIMARY KEY (user_id, post_id),

        CONSTRAINT FK_saved_posts_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE CASCADE,

        CONSTRAINT FK_saved_posts_post
            FOREIGN KEY (post_id)
            REFERENCES dbo.posts(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   19. STORY_VIEWS
   ========================================================= */

IF OBJECT_ID(N'dbo.story_views', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.story_views (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        story_id INT NOT NULL,
        user_id INT NOT NULL,

        viewed_at DATETIME2 NOT NULL
            CONSTRAINT DF_story_views_viewed_at DEFAULT SYSDATETIME(),

        CONSTRAINT UQ_story_views
            UNIQUE (story_id, user_id),

        CONSTRAINT FK_story_views_story
            FOREIGN KEY (story_id)
            REFERENCES dbo.stories(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_story_views_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   20. MESSAGE_VIEWS
   ========================================================= */

IF OBJECT_ID(N'dbo.message_views', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.message_views (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        message_id INT NOT NULL,
        user_id INT NOT NULL,

        viewed_at DATETIME2 NOT NULL
            CONSTRAINT DF_message_views_viewed_at DEFAULT SYSDATETIME(),

        CONSTRAINT UQ_message_views
            UNIQUE (message_id, user_id),

        CONSTRAINT FK_message_views_message
            FOREIGN KEY (message_id)
            REFERENCES dbo.messages(id)
            ON DELETE NO ACTION,

        CONSTRAINT FK_message_views_user
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(id)
            ON DELETE NO ACTION
    );
END;


/* =========================================================
   21. INDEXES
   Create only when missing.
   ========================================================= */

IF OBJECT_ID(N'dbo.notifications', N'U') IS NOT NULL
AND NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'idx_notifications_receiver'
      AND object_id = OBJECT_ID(N'dbo.notifications')
)
BEGIN
    CREATE INDEX idx_notifications_receiver
    ON dbo.notifications(receiver_id);
END;


IF OBJECT_ID(N'dbo.stories', N'U') IS NOT NULL
AND NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_stories_expires_at_user_id'
      AND object_id = OBJECT_ID(N'dbo.stories')
)
BEGIN
    CREATE INDEX IX_stories_expires_at_user_id
    ON dbo.stories(expires_at, user_id)
    INCLUDE (media_type, created_at);
END;


IF OBJECT_ID(N'dbo.post_media', N'U') IS NOT NULL
AND NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_post_media_post_id'
      AND object_id = OBJECT_ID(N'dbo.post_media')
)
BEGIN
    CREATE INDEX IX_post_media_post_id
    ON dbo.post_media(post_id);
END;


IF OBJECT_ID(N'dbo.comment_media', N'U') IS NOT NULL
AND NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_comment_media_comment_id'
      AND object_id = OBJECT_ID(N'dbo.comment_media')
)
BEGIN
    CREATE INDEX IX_comment_media_comment_id
    ON dbo.comment_media(comment_id);
END;


IF OBJECT_ID(N'dbo.message_media', N'U') IS NOT NULL
AND NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_message_media_message_id'
      AND object_id = OBJECT_ID(N'dbo.message_media')
)
BEGIN
    CREATE INDEX IX_message_media_message_id
    ON dbo.message_media(message_id);
END;


IF OBJECT_ID(N'dbo.reactions', N'U') IS NOT NULL
AND NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_reactions_post_id'
      AND object_id = OBJECT_ID(N'dbo.reactions')
)
BEGIN
    CREATE INDEX IX_reactions_post_id
    ON dbo.reactions(post_id)
    WHERE post_id IS NOT NULL;
END;


PRINT N'Fella schema initialization completed.';
