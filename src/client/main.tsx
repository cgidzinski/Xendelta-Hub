import { Fragment } from "react";
import * as ReactDOM from "react-dom/client";
import {
  createRoutesFromElements,
  createBrowserRouter,
  RouterProvider,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";
import AppThemeProvider from "./theme/AppThemeProvider";
import { QueryClient, QueryCache, MutationCache, QueryClientProvider } from "@tanstack/react-query";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";

// Error monitoring
import { ErrorBoundary } from "./config/bugsnag";
import { reportApiError } from "./config/api";

// Components
import ErrorPage from "./components/ErrorPage";
import NavBar from "./components/navbars/NavBar";
import PWA from "./pwa/PWA";
import ConfirmProvider from "./components/ui/ConfirmProvider";
import AppSnackbarProvider from "./components/ui/AppSnackbarProvider";
import ProtectedRoute from "./components/routeguards/ProtectedRoute";
import UnprotectedRoute from "./components/routeguards/UnprotectedRoute";
import AdminRoute from "./components/routeguards/AdminRoute";

// Contexts
import { lazyPage } from "./utils/lazyPage";
import { recipaintRoutes } from "./routes/Internal/Recipaint/routes";
import { xendriveRoutes } from "./routes/Internal/XenDrive/routes";
import { storageRoutes } from "./routes/Internal/Storage/routes";
import { xenlinkRoutes } from "./routes/Internal/XenLink/routes";
import { xensplitRoutes } from "./routes/Internal/Xensplit/routes";
import { xenroutineRoutes } from "./routes/Internal/XenRoutine/routes";
import { xenkitchenRoutes } from "./routes/Internal/XenKitchen/routes";
import { xenbudgetRoutes } from "./routes/Internal/XenBudget/routes";
import { xenstartRoutes } from "./routes/Internal/XenStart/routes";
import { xennoteRoutes } from "./routes/Internal/XenNote/routes";
import { xenformsRoutes } from "./routes/Internal/XenForms/routes";
import { NavBarProvider } from "./contexts/NavBarContext";
import { AuthProvider } from "./contexts/AuthContext";
import { SocketProvider } from "./contexts/SocketContext";
import { CHAT_ENABLED } from "@shared/features";
import { CallProvider } from "./contexts/CallContext";
import CallOverlay from "./components/calls/CallOverlay";

// Routes - External
const Landing = lazyPage(() => import("./routes/External/Landing/Landing"));
const Features = lazyPage(() => import("./routes/External/Features/Features"));
const Blog = lazyPage(() => import("./routes/External/BlogPublic/Blog"));
const BlogPostDetail = lazyPage(() => import("./routes/External/BlogPublic/BlogPostDetail"));
const Login = lazyPage(() => import("./routes/External/Auth/Login"));
const Signup = lazyPage(() => import("./routes/External/Auth/Signup"));
const Reset = lazyPage(() => import("./routes/External/Auth/Reset"));
const ConfirmEmail = lazyPage(() => import("./routes/External/Auth/ConfirmEmail"));
const AuthCallback = lazyPage(() => import("./routes/External/Auth/AuthCallback"));
const XenNotePublicNote = lazyPage<object>(() =>
  import("./routes/External/XenNotePublic/XenNotePublic").then((m) => ({ default: m.XenNotePublicNote })),
);
const XenNotePublicNotebook = lazyPage<object>(() =>
  import("./routes/External/XenNotePublic/XenNotePublic").then((m) => ({ default: m.XenNotePublicNotebook })),
);
const XenDriveDownload = lazyPage(() => import("./routes/External/XenDriveDownload/XenDriveDownload"));
const XenDriveFolderPublic = lazyPage(() => import("./routes/External/XenDriveFolderPublic/XenDriveFolderPublic"));
const XenFormsPublic = lazyPage(() => import("./routes/External/XenFormsPublic/XenFormsPublic"));

// Routes - Internal
const Home = lazyPage(() => import("./routes/Internal/Home/Home"));
const People = lazyPage(() => import("./routes/Internal/People/People"));
const PersonProfile = lazyPage(() => import("./routes/Internal/People/PersonProfile"));
const Settings = lazyPage(() => import("./routes/Internal/Settings/Settings"));
const Chat = lazyPage(() => import("./routes/Internal/Chat/Chat"));
const ChatHome = lazyPage(() => import("./routes/Internal/Chat/ChatHome"));
const SavedMessages = lazyPage(() => import("./routes/Internal/Messages/SavedMessages"));
const CommunitySettings = lazyPage(() => import("./routes/Internal/Communities/settings/CommunitySettings"));
const About = lazyPage(() => import("./routes/Internal/About/About"));
const WhatsNewRedirect = lazyPage<object>(() =>
  import("./routes/Internal/About/About").then((m) => ({ default: m.WhatsNewRedirect })),
);
const Feedback = lazyPage(() => import("./routes/Internal/Feedback/Feedback"));
const Notifications = lazyPage(() => import("./routes/Internal/Notifications/Notifications"));
const InternalBlog = lazyPage(() => import("./routes/Internal/Blog/InternalBlog"));
const InternalBlogPostDetail = lazyPage(() => import("./routes/Internal/Blog/InternalBlogPostDetail"));
const Shop = lazyPage(() => import("./routes/Internal/Shop/Shop"));
const Inventory = lazyPage(() => import("./routes/Internal/Inventory/Inventory"));
const Billing = lazyPage(() => import("./routes/Internal/Billing/Billing"));
const Share = lazyPage(() => import("./routes/Internal/Share/Share"));
const XenLinkRedirect = lazyPage(() => import("./routes/External/XenLinkRedirect/XenLinkRedirect"));
// Routes - Xensplit
// Routes - XenRoutine

// Routes - XenKitchen
const XenKitchenPublic = lazyPage(() => import("./routes/External/XenKitchenPublic/XenKitchenPublic"));
const XenKitchenPublicBook = lazyPage(() => import("./routes/External/XenKitchenPublic/XenKitchenPublicBook"));
const XenKitchenPublicBookPrint = lazyPage(
  () => import("./routes/External/XenKitchenPublic/XenKitchenPublicBookPrint"),
);
const XenKitchenBookPrint = lazyPage(() => import("./routes/Internal/XenKitchen/BookPrint"));
// Routes - XenBudget
// Routes - Admin
const AdminLayout = lazyPage(() => import("./routes/Admin/AdminLayout"));
const AdminOverview = lazyPage(() => import("./routes/Admin/Overview"));
const Users = lazyPage(() => import("./routes/Admin/Users"));
const UserDetail = lazyPage(() => import("./routes/Admin/UserDetail"));
const AdminStorage = lazyPage(() => import("./routes/Admin/Storage"));
const AdminMoney = lazyPage(() => import("./routes/Admin/Money"));
const AdminBilling = lazyPage(() => import("./routes/Admin/Billing"));
const AdminMessaging = lazyPage(() => import("./routes/Admin/Messaging"));
const AdminFeedback = lazyPage(() => import("./routes/Admin/Feedback"));
const AdminSystem = lazyPage(() => import("./routes/Admin/System"));
const AdminAudit = lazyPage(() => import("./routes/Admin/Audit"));
const AdminBlog = lazyPage(() => import("./routes/Admin/Blog"));
const BlogPostForm = lazyPage(() => import("./routes/Admin/BlogPostForm"));
const RecipaintPublic = lazyPage(() => import("./routes/External/RecipaintPublic/RecipaintPublic"));

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      {/* Public routes - accessible without authentication */}
      <Route
        path="/login"
        element={
          <UnprotectedRoute>
            <Login />
          </UnprotectedRoute>
        }
        errorElement={<ErrorPage />}
      />
      <Route
        path="/signup"
        element={
          <UnprotectedRoute>
            <Signup />
          </UnprotectedRoute>
        }
        errorElement={<ErrorPage />}
      />
      <Route
        path="/reset-password"
        element={
          <UnprotectedRoute>
            <Reset />
          </UnprotectedRoute>
        }
        errorElement={<ErrorPage />}
      />
      <Route path="/confirm-email" element={<ConfirmEmail />} errorElement={<ErrorPage />} />
      <Route path="/auth/callback" element={<AuthCallback />} errorElement={<ErrorPage />} />
      {/* Landing page - public, redirects authenticated users */}
      <Route
        path="/"
        element={
          <UnprotectedRoute>
            <Landing />
          </UnprotectedRoute>
        }
        errorElement={<ErrorPage />}
      />
      <Route
        path="/features"
        element={
          <UnprotectedRoute>
            <Features />
          </UnprotectedRoute>
        }
        errorElement={<ErrorPage />}
      />
      <Route
        path="/blog"
        element={
          <UnprotectedRoute>
            <Blog />
          </UnprotectedRoute>
        }
        errorElement={<ErrorPage />}
      />
      <Route
        path="/blog/:slug"
        element={
          <UnprotectedRoute>
            <BlogPostDetail />
          </UnprotectedRoute>
        }
        errorElement={<ErrorPage />}
      />
      <Route path="/xendrive/:shareToken" element={<XenDriveDownload />} errorElement={<ErrorPage />} />
      <Route path="/xendrive/f/:token" element={<XenDriveFolderPublic />} errorElement={<ErrorPage />} />
      <Route path="/n/:token" element={<XenNotePublicNote />} errorElement={<ErrorPage />} />
      <Route path="/f/:token" element={<XenFormsPublic />} errorElement={<ErrorPage />} />
      <Route path="/n/b/:token" element={<XenNotePublicNotebook />} errorElement={<ErrorPage />} />
      <Route path="/x/:slug" element={<XenLinkRedirect />} errorElement={<ErrorPage />} />
      <Route path="/recipaint/:id" element={<RecipaintPublic />} errorElement={<ErrorPage />} />
      <Route path="/k/:token" element={<XenKitchenPublic />} errorElement={<ErrorPage />} />
      <Route path="/k/b/:token" element={<XenKitchenPublicBook />} errorElement={<ErrorPage />} />
      <Route path="/k/b/:token/print" element={<XenKitchenPublicBookPrint />} errorElement={<ErrorPage />} />
      <Route path="/k/b/:token/:itemId" element={<XenKitchenPublic />} errorElement={<ErrorPage />} />
      {/* A cookbook to print: on its own page, without the app's menus, so they stay out of the PDF */}
      <Route
        path="/internal/xenkitchen/books/:bookId/print"
        element={
          <ProtectedRoute>
            <XenKitchenBookPrint />
          </ProtectedRoute>
        }
        errorElement={<ErrorPage />}
      />
      {/* Internal routes - require authentication */}
      <Route
        path="/internal"
        element={
          <ProtectedRoute>
            <Outlet />
          </ProtectedRoute>
        }
        errorElement={<ErrorPage />}
      >
        {xenstartRoutes}
        <Route element={<NavBar />}>
          <Route index element={<Home />} />
          {/* Settings split out of the old Profile page; the old address still lands somewhere useful. */}
          <Route path="settings" element={<Settings />} />
          <Route path="settings/:tab" element={<Settings />} />
          <Route path="profile" element={<Navigate to="/internal/settings/account" replace />} />
          <Route path="people" element={<People />} />
          <Route path="people/:userId" element={<PersonProfile />} />
          {CHAT_ENABLED ? (
            <>
              <Route path="chat" element={<ChatHome />} />
              <Route path="messages" element={<Chat />} />
              <Route path="saved-messages" element={<SavedMessages />} />
              <Route path="messages/:conversationId" element={<Chat />} />
              <Route path="communities" element={<Chat />} />
              <Route path="communities/:communityId" element={<Chat />} />
              <Route path="communities/:communityId/settings" element={<CommunitySettings />} />
              <Route path="communities/:communityId/settings/:tab" element={<CommunitySettings />} />
              <Route path="communities/:communityId/:channelId" element={<Chat />} />
            </>
          ) : (
            // Chat is hidden (shared/features.ts): old links and notifications land on Home.
            <>
              <Route path="chat/*" element={<Navigate to="/internal" replace />} />
              <Route path="messages/*" element={<Navigate to="/internal" replace />} />
              <Route path="saved-messages" element={<Navigate to="/internal" replace />} />
              <Route path="communities/*" element={<Navigate to="/internal" replace />} />
            </>
          )}
          <Route path="notifications" element={<Notifications />} />
          {/* Where something shared into the app from another app (the manifest's share_target) is saved */}
          <Route path="share" element={<Share />} />
          <Route path="about" element={<About />} />
          {/* The About page used to be called What's new: keep old links working */}
          <Route path="whats-new" element={<WhatsNewRedirect />} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="blog" element={<InternalBlog />} />
          <Route path="blog/:slug" element={<InternalBlogPostDetail />} />
          {recipaintRoutes}
          {xendriveRoutes}
          {storageRoutes}
          {/* XenDrive was called XenBox: keep old bookmarks working */}
          <Route path="xenbox/*" element={<Navigate to="/internal/xendrive" replace />} />
          {xenlinkRoutes}
          <Route path="shop" element={<Shop />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="billing" element={<Billing />} />
          {xensplitRoutes}
          {xenroutineRoutes}
          {xenkitchenRoutes}
          {xenbudgetRoutes}
          {xennoteRoutes}
          {xenformsRoutes}
        </Route>
      </Route>
      {/* Admin routes - require the admin role; AdminLayout is the sidebar shell */}
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminLayout />
          </AdminRoute>
        }
        errorElement={<ErrorPage />}
      >
        <Route path="" element={<AdminOverview />} />
        <Route path="users" element={<Users />} />
        <Route path="users/:userId" element={<UserDetail />} />
        <Route path="storage" element={<AdminStorage />} />
        <Route path="money" element={<AdminMoney />} />
        <Route path="billing" element={<AdminBilling />} />
        <Route path="messaging" element={<AdminMessaging />} />
        <Route path="system" element={<AdminSystem />} />
        <Route path="feedback" element={<AdminFeedback />} />
        <Route path="audit" element={<AdminAudit />} />
        <Route path="blog" element={<AdminBlog />} />
        <Route path="blog/new" element={<BlogPostForm />} />
        <Route path="blog/:id/edit" element={<BlogPostForm />} />
      </Route>
    </>,
  ),
);

// Create a client
const queryClient = new QueryClient({
  // react-query only calls cache-level onError once retries are exhausted, so a request that
  // fails once and then succeeds on retry (a transient gateway blip, a brief network drop)
  // never reaches reportApiError — unlike reporting from the axios interceptor directly, which
  // would fire on every attempt including ones that self-heal.
  queryCache: new QueryCache({ onError: reportApiError }),
  mutationCache: new MutationCache({ onError: reportApiError }),
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: (failureCount, error) => {
        // Don't retry on 401 errors
        if (error.message.includes("Unauthorized")) {
          return false;
        }
        return failureCount < 3;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Failed to find the root element");

const AppErrorBoundary = ErrorBoundary ?? Fragment;

ReactDOM.createRoot(rootElement).render(
  <AppErrorBoundary>
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <QueryClientProvider client={queryClient}>
        {/* AuthProvider is now OUTSIDE the theme: AppThemeProvider reads the signed-in
            user's theme preference, so it has to sit below both the query client and
            auth. It renders CssBaseline itself, once the palette is resolved. */}
        <AuthProvider>
          <AppThemeProvider>
            <SocketProvider>
              <NavBarProvider>
                <AppSnackbarProvider>
                  <ConfirmProvider>
                    <CallProvider>
                      <RouterProvider router={router} />
                      <CallOverlay />
                    </CallProvider>
                    <PWA />
                  </ConfirmProvider>
                </AppSnackbarProvider>
              </NavBarProvider>
            </SocketProvider>
          </AppThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </LocalizationProvider>
  </AppErrorBoundary>,
);
