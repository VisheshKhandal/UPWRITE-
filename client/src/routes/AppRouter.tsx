import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { RootLayout } from "../layouts/RootLayout";
import { AuthLayout } from "../layouts/AuthLayout";
import { ReaderLayout } from "../layouts/ReaderLayout";
import { AppLayout } from "../layouts/AppLayout";
import { ProtectedRoute } from "./ProtectedRoute";
import { AdminRoute } from "./AdminRoute";
import { PublicOnlyRoute } from "./PublicOnlyRoute";
import { ArticleDetailSkeleton } from "../components/article/ArticleDetailSkeleton";

const LoginPage = lazy(() => import("../pages/auth/LoginPage"));
const LandingPage = lazy(() => import("../pages/landing/LandingPage"));
const RegisterPage = lazy(() => import("../pages/auth/RegisterPage"));
const VerifyEmailPage = lazy(() => import("../pages/auth/VerifyEmailPage"));
const ForgotPasswordPage = lazy(() => import("../pages/auth/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("../pages/auth/ResetPasswordPage"));
const FeedPage = lazy(() => import("../pages/feed/FeedPage"));
const ArticleDetailPage = lazy(() => import("../pages/articles/ArticleDetailPage"));
const WritePage = lazy(() => import("../pages/write/WritePage"));
const ProfilePage = lazy(() => import("../pages/profile/ProfilePage"));
const SearchPage = lazy(() => import("../pages/search/SearchPage"));
const NotificationsPage = lazy(() => import("../pages/notifications/NotificationsPage"));
const SavedPage = lazy(() => import("../pages/collections/SavedPage"));
const ProfileSettingsPage = lazy(() => import("../pages/settings/ProfileSettingsPage"));
const AboutPage = lazy(() => import("../pages/about/AboutPage"));
const HelpPage = lazy(() => import("../pages/help/HelpPage"));
const NotFoundPage = lazy(() => import("../pages/NotFoundPage"));
const ReviewPage = lazy(() => import("../pages/review/ReviewPage"));
const StudioPage = lazy(() => import("../pages/studio/StudioPage"));
const SynthesisPage = lazy(() => import("../pages/synthesis/SynthesisPage"));
const SynthesisWorkspacePage = lazy(() => import("../pages/synthesis/SynthesisWorkspacePage"));
const PublicSynthesisPage = lazy(() => import("../pages/synthesis/PublicSynthesisPage"));
const IntroPage = lazy(() => import("../pages/intro/IntroPage"));
const AdminLayout = lazy(() => import("../pages/admin/AdminLayout"));
const AdminOverview = lazy(() => import("../pages/admin/AdminOverview"));
const AdminInbox = lazy(() => import("../pages/admin/AdminInbox"));
const AdminSentPage = lazy(() => import("../pages/admin/AdminSentPage"));
const AdminDraftsPage = lazy(() => import("../pages/admin/AdminDraftsPage"));
const AdminSubmissionsPage = lazy(() => import("../pages/admin/AdminSubmissionsPage"));
const AdminConversationPage = lazy(() => import("../pages/admin/AdminConversationPage"));
const TicketListPage = lazy(() => import("../pages/admin/TicketListPage"));
const TicketDetailPage = lazy(() => import("../pages/admin/TicketDetailPage"));

const LegacyProfileRedirect = () => {
  const { username = "" } = useParams();
  return <Navigate to={username ? `/profile/${encodeURIComponent(username)}` : "/"} replace />;
};

const PageLoader = () => (
  <div className="grid min-h-[50vh] place-items-center">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-ink-300 border-t-ink-950 dark:border-ink-700 dark:border-t-ink-50" />
  </div>
);

const RootEntry = () => {
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  return accessToken ? <AppLayout /> : <LandingPage />;
};

export const AppRouter = () => (
  <BrowserRouter>
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<RootLayout />}>
          <Route element={<AuthLayout />}>
            <Route path="/verify-email" element={<VerifyEmailPage />} />
          </Route>

          <Route element={<PublicOnlyRoute />}>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>
          </Route>

          <Route element={<ReaderLayout />}>
            <Route
              path="/articles/:username/:slug"
              element={
                <Suspense fallback={<ArticleDetailSkeleton shell />}>
                  <ArticleDetailPage />
                </Suspense>
              }
            />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/intro" element={<IntroPage />} />
          </Route>

          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminOverview />} />
              <Route path="sent" element={<AdminSentPage />} />
              <Route path="drafts" element={<AdminDraftsPage />} />
              <Route path="submissions/type/:type/:id?" element={<AdminSubmissionsPage />} />
              <Route path="submissions/:id?" element={<AdminSubmissionsPage />} />
              <Route path="conversations/:id" element={<AdminConversationPage />} />
              <Route path="tickets" element={<TicketListPage />} />
              <Route path="tickets/status/:status" element={<TicketListPage />} />
              <Route path="tickets/view/:id" element={<TicketDetailPage />} />
              <Route path=":folder/:id?" element={<AdminInbox />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>
          </Route>

          <Route path="/" element={<RootEntry />}>
            <Route index element={<FeedPage />} />
          </Route>

          <Route element={<AppLayout />}>
            <Route path="/today" element={<FeedPage />} />
            <Route path="/read" element={<SearchPage />} />
            <Route path="/profile/:username" element={<ProfilePage />} />
            <Route path="/u/:username" element={<LegacyProfileRedirect />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/learn" element={<ReviewPage />} />
            <Route path="/review" element={<Navigate to="/learn" replace />} />
            <Route path="/saved" element={<SavedPage />} />
            <Route path="/library" element={<SavedPage />} />
            <Route path="/bookmarks" element={<Navigate to="/saved" replace />} />
            <Route path="/collections" element={<Navigate to="/saved" replace />} />
            <Route path="/write" element={<WritePage />} />
            <Route path="/synthesis/public/:id" element={<PublicSynthesisPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/synthesis" element={<SynthesisPage mode="dashboard" />} />
              <Route path="/synthesis/new" element={<SynthesisPage mode="new" />} />
              <Route path="/synthesis/:id" element={<SynthesisWorkspacePage />} />
              <Route path="/studio" element={<StudioPage />} />
              <Route path="/write/:id" element={<WritePage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/settings" element={<Navigate to="/settings/profile" replace />} />
              <Route path="/settings/profile" element={<ProfileSettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  </BrowserRouter>
);
