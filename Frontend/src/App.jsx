import { Navigate, Route, Routes } from "react-router-dom";

import { useAuth } from "./context/useAuth";

import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import AccountSecurityPage from "./pages/AccountSecurityPage";
import ChatPage from "./pages/ChatPage";
import FriendsPage from "./pages/FriendsPage";

import ProtectedRoute from "./components/routing/ProtectedRoute";

export default function App() {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />

      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/chat" replace /> : <LoginPage />}
      />

      <Route
        path="/register"
        element={isAuthenticated ? <Navigate to="/chat" replace /> : <RegisterPage />}
      />

      <Route path="/verify-email" element={<VerifyEmailPage />} />

      <Route
        path="/forgot-password"
        element={isAuthenticated ? <Navigate to="/chat" replace /> : <ForgotPasswordPage />}
      />

      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        path="/account/security"
        element={
          <ProtectedRoute>
            <AccountSecurityPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/friends"
        element={
          <ProtectedRoute>
            <FriendsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/chat"
        element={
          <ProtectedRoute>
            <ChatPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="*"
        element={<Navigate to={isAuthenticated ? "/chat" : "/"} replace />}
      />
    </Routes>
  );
}