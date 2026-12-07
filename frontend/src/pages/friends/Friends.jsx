import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../../components/NavBar";
import LeftSidebar from "../../components/LeftSidebar";
import NoticeModal from "../../components/NoticeModal";
import { assetUrl, fetchAPI, readUser } from "../../services/api";
import feedStyles from "../feed/feed.module.css";

export default function Friends() {
  const currentUser = readUser();
  const [tab, setTab] = useState("suggestions");
  const [suggestions, setSuggestions] = useState([]);
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sentMap, setSentMap] = useState({});
  const [dismissedIds, setDismissedIds] = useState({});
  const [modal, setModal] = useState({
    isOpen: false,
    type: "info",
    title: "",
    message: "",
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAPI("/social/friends/suggestions?limit=20").catch(() => ({ data: [] })),
      currentUser?.id
        ? fetchAPI(`/social/friends/${encodeURIComponent(currentUser.id)}`).catch(() => ({ data: [] }))
        : Promise.resolve({ data: [] }),
    ])
      .then(([sugRes, friendsRes]) => {
        if (!active) return;
        setSuggestions(sugRes.data || []);
        setFriends(friendsRes.data || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  const handleAddFriend = async (id, name) => {
    try {
      await fetchAPI(`/social/friends/request/${id}`, { method: "POST" });
      setSentMap((prev) => ({ ...prev, [id]: true }));
      setModal({
        isOpen: true,
        type: "success",
        title: "Đã gửi lời mời",
        message: `Đã gửi lời mời kết bạn tới ${name}.`,
      });
    } catch (err) {
      setModal({
        isOpen: true,
        type: "error",
        title: "Lỗi",
        message: err.message || "Không thể gửi lời mời kết bạn.",
      });
    }
  };

  const handleDismiss = (id) => {
    setDismissedIds((prev) => ({ ...prev, [id]: true }));
  };

  const visibleSuggestions = suggestions.filter((u) => !dismissedIds[u.id]);

  return (
    <div className={feedStyles.pageWrapper}>
      <Navbar />
      <div className={feedStyles.feedLayout}>
        <LeftSidebar />

        <main className={feedStyles.feedColumn} style={{ maxWidth: "900px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", marginBottom: "18px" }}>
            <div>
              <h1 className={feedStyles.heading} style={{ marginBottom: "4px" }}>Bạn bè</h1>
              <p className={feedStyles.subtitle}>Khám phá những người bạn có thể biết và danh sách bạn bè</p>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setTab("suggestions")}
                style={{
                  padding: "8px 16px",
                  borderRadius: "20px",
                  border: "none",
                  fontWeight: "600",
                  fontSize: "14px",
                  cursor: "pointer",
                  backgroundColor: tab === "suggestions" ? "#e7f3ff" : "var(--bg-hover)",
                  color: tab === "suggestions" ? "#1877f2" : "var(--text-primary)",
                }}
              >
                Gợi ý kết bạn ({visibleSuggestions.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("all")}
                style={{
                  padding: "8px 16px",
                  borderRadius: "20px",
                  border: "none",
                  fontWeight: "600",
                  fontSize: "14px",
                  cursor: "pointer",
                  backgroundColor: tab === "all" ? "#e7f3ff" : "var(--bg-hover)",
                  color: tab === "all" ? "#1877f2" : "var(--text-primary)",
                }}
              >
                Tất cả bạn bè ({friends.length})
              </button>
            </div>
          </div>

          {loading ? (
            <div style={{ backgroundColor: "var(--bg-card)", borderRadius: "10px", padding: "32px", textAlign: "center", color: "var(--text-secondary)", border: "1px solid var(--border-color)" }}>
              Đang tải...
            </div>
          ) : tab === "suggestions" ? (
            <section>
              <h2 style={{ fontSize: "18px", fontWeight: "700", margin: "0 0 14px", color: "var(--text-primary)" }}>
                Những người bạn có thể biết
              </h2>
              {visibleSuggestions.length === 0 ? (
                <div style={{ backgroundColor: "var(--bg-card)", borderRadius: "10px", padding: "32px", textAlign: "center", color: "var(--text-secondary)", border: "1px solid var(--border-color)" }}>
                  Hiện chưa có gợi ý kết bạn nào.
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "12px" }}>
                  {visibleSuggestions.map((user) => {
                    const name = user.full_name || user.username;
                    const initial = name.charAt(0).toUpperCase();
                    const isSent = Boolean(sentMap[user.id]);

                    return (
                      <div
                        key={user.id}
                        style={{
                          backgroundColor: "var(--bg-card)",
                          border: "1px solid var(--border-color)",
                          borderRadius: "10px",
                          overflow: "hidden",
                          boxShadow: "var(--shadow)",
                          display: "flex",
                          flexDirection: "column",
                        }}
                      >
                        <Link to={`/profile?id=${user.id}`} style={{ textDecoration: "none", display: "block" }}>
                          <div
                            style={{
                              width: "100%",
                              aspectRatio: "1 / 1",
                              backgroundColor: "var(--primary)",
                              color: "#fff",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "48px",
                              fontWeight: "700",
                              backgroundSize: "cover",
                              backgroundPosition: "center",
                              backgroundImage: user.avatar ? `url('${assetUrl(user.avatar)}')` : "none",
                            }}
                          >
                            {!user.avatar && initial}
                          </div>
                        </Link>

                        <div style={{ padding: "12px", display: "flex", flexDirection: "column", gap: "6px", flex: 1 }}>
                          <Link
                            to={`/profile?id=${user.id}`}
                            style={{
                              fontWeight: "700",
                              fontSize: "15px",
                              color: "var(--text-primary)",
                              textDecoration: "none",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {name}
                          </Link>
                          <span style={{ fontSize: "13px", color: "var(--text-secondary)", minHeight: "18px" }}>
                            {user.mutual_count > 0 ? `${user.mutual_count} bạn chung` : "Gợi ý cho bạn"}
                          </span>

                          <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "auto", paddingTop: "6px" }}>
                            <button
                              type="button"
                              onClick={() => handleAddFriend(user.id, name)}
                              disabled={isSent}
                              style={{
                                width: "100%",
                                padding: "8px 12px",
                                borderRadius: "6px",
                                border: "none",
                                backgroundColor: isSent ? "var(--bg-hover)" : "#1877f2",
                                color: isSent ? "var(--text-secondary)" : "#fff",
                                fontSize: "14px",
                                fontWeight: "600",
                                cursor: isSent ? "default" : "pointer",
                              }}
                            >
                              {isSent ? "Đã gửi lời mời" : "Thêm bạn bè"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismiss(user.id)}
                              style={{
                                width: "100%",
                                padding: "8px 12px",
                                borderRadius: "6px",
                                border: "none",
                                backgroundColor: "var(--bg-hover)",
                                color: "var(--text-primary)",
                                fontSize: "14px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              Gỡ
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : (
            <section>
              <h2 style={{ fontSize: "18px", fontWeight: "700", margin: "0 0 14px", color: "var(--text-primary)" }}>
                Tất cả bạn bè
              </h2>
              {friends.length === 0 ? (
                <div style={{ backgroundColor: "var(--bg-card)", borderRadius: "10px", padding: "32px", textAlign: "center", color: "var(--text-secondary)", border: "1px solid var(--border-color)" }}>
                  Chưa có bạn bè nào.
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "12px" }}>
                  {friends.map((friend) => {
                    const name = friend.full_name || friend.username;
                    return (
                      <Link
                        key={friend.id}
                        to={`/profile?id=${friend.id}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "12px",
                          padding: "12px",
                          borderRadius: "10px",
                          border: "1px solid var(--border-color)",
                          backgroundColor: "var(--bg-card)",
                          textDecoration: "none",
                          color: "inherit",
                        }}
                      >
                        <div
                          style={{
                            width: "52px",
                            height: "52px",
                            borderRadius: "50%",
                            backgroundColor: "var(--primary)",
                            color: "#fff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: "700",
                            fontSize: "18px",
                            flexShrink: 0,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                            backgroundImage: friend.avatar ? `url('${assetUrl(friend.avatar)}')` : "none",
                          }}
                        >
                          {!friend.avatar && name.charAt(0).toUpperCase()}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: "600", fontSize: "15px", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {name}
                          </div>
                          {friend.bio && (
                            <div style={{ fontSize: "12px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {friend.bio}
                            </div>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      <NoticeModal
        isOpen={modal.isOpen}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        confirmText="OK"
        onClose={() => setModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
