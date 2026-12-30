import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import VerifyOtp from "./pages/auth/VerifyOtp";
import ForgotPassword from "./pages/auth/ForgotPassword";
import Feed from "./pages/feed/Feed";
import Profile from "./pages/profile/Profile";
import SavedPosts from "./pages/feed/SavedPosts";
import SessionGuard from "./components/SessionGuard";
import Search from './pages/Search';
import Chat from "./pages/chat/Chat";
import Notification from "./pages/Notification/Notification";
import Friends from "./pages/friends/Friends";
import Admin from "./pages/admin/Admin";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-otp" element={<VerifyOtp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/feed" element={<SessionGuard><Feed /></SessionGuard>} />
        <Route path="/friends" element={<SessionGuard><Friends /></SessionGuard>} />
        <Route path="/profile" element={<SessionGuard><Profile /></SessionGuard>} />
        <Route path="/saved" element={<SessionGuard><SavedPosts /></SessionGuard>} />
        <Route path="/search" element={<SessionGuard><Search /></SessionGuard>} />
        <Route path="/chat" element={<SessionGuard><Chat /></SessionGuard>} />
        <Route path="/notifications" element={<SessionGuard><Notification /></SessionGuard>} />
        <Route path="/admin" element={<SessionGuard><Admin /></SessionGuard>} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
