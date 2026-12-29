import { FormEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AtSign,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Laptop,
  Lock,
  Mail,
  Palette,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { AppearanceCustomizer } from "../../components/settings/AppearanceCustomizer";
import { AppearanceLivePreview } from "../../components/settings/AppearanceLivePreview";
import { PortfolioSettingsSection } from "../../components/settings/PortfolioSettingsSection";
import {
  SegmentedControl,
  SettingsRow,
  SettingsSection,
  SettingsToggle
} from "../../components/settings/SettingsPrimitives";
import { UploadDropzone } from "../../components/common/UploadDropzone";
import { EmailVerificationOtpForm } from "../../components/auth/EmailVerificationOtpForm";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Textarea } from "../../components/ui/Textarea";
import { useLogoutAllMutation } from "../../features/auth/authApi";
import { logout, setCurrentUser } from "../../features/auth/authSlice";
import {
  useDeleteAccountMutation,
  useDisableTwoFactorMutation,
  useEnableTwoFactorMutation,
  useRegenerateBackupCodesMutation,
  useResendVerificationMutation,
  useResetAppearanceMutation,
  useRevokeSessionMutation,
  useSettingsOverviewQuery,
  useStartTwoFactorMutation,
  useUpdateAppearanceMutation,
  useUpdatePasswordMutation,
  useUpdatePrivacyMutation,
  useUpdateRecoveryMutation
} from "../../features/settings/settingsApi";
import { useUpdateProfileMutation } from "../../features/profiles/profilesApi";
import { pushToast, setTheme } from "../../features/ui/uiSlice";
import { useUploadImageMutation } from "../../features/uploads/uploadsApi";
import { ModalDialog } from "../../motion/overlays";
import { useReducedMotionPreference } from "../../motion/system";
import { baseApi } from "../../services/baseApi";
import type { AppearanceSettings, PrivacySettings } from "../../types/models";
import {
  applyAppearanceToDocument,
  resolveEffectiveAppearance,
  triggerThemeTransition,
  writeCachedAppearance
} from "../../utils/appearance";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatDate";
import { clearUserScopedStorage } from "../../utils/userLocalData";

type SettingsTabId = "profile" | "appearance" | "account" | "security";
type PendingConfirmAction = "reset_appearance" | "logout_all" | "delete_account" | null;

const SETTINGS_TABS: readonly {
  id: SettingsTabId;
  label: string;
  subtitle: string;
  icon: typeof UserRound;
}[] = [
  { id: "profile", label: "Profile", subtitle: "Public identity, bio, skills & links", icon: UserRound },
  { id: "appearance", label: "Appearance", subtitle: "Themes, color palettes, accents & typography", icon: Palette },
  { id: "account", label: "Account", subtitle: "Verification, privacy & data exports", icon: AtSign },
  { id: "security", label: "Security", subtitle: "Password, active sessions, 2FA & activity", icon: ShieldCheck }
];

const SECURITY_EVENT_LABELS: Record<string, string> = {
  login_success: "Signed in",
  login_failed: "Failed sign-in attempt",
  password_changed: "Password updated",
  two_factor_enabled: "Two-factor authentication enabled",
  two_factor_disabled: "Two-factor authentication disabled",
  backup_codes_regenerated: "Backup codes regenerated",
  new_device_login: "Sign-in from new device",
  unusual_location_login: "Sign-in from unusual location",
  multiple_failed_attempts: "Multiple failed sign-in attempts",
  session_revoked: "Device session signed out",
  account_deletion_requested: "Account deletion requested",
  data_export_requested: "Data export requested",
  verification_email_sent: "Verification email sent",
  email_verified: "Email address verified",
  password_reset_requested: "Password reset requested",
  recovery_email_updated: "Recovery email updated"
};

const isSettingsTabId = (value: string | null | undefined): value is SettingsTabId =>
  value === "profile" || value === "appearance" || value === "account" || value === "security";

const parseTags = (raw: string): string[] =>
  raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export default function ProfileSettingsPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotionPreference();

  const authUser = useAppSelector((state) => state.auth.user);
  const token = useAppSelector((state) => state.auth.accessToken);
  const theme = useAppSelector((state) => state.ui.theme);

  const { data: overview, isLoading: overviewLoading, isError: overviewError } = useSettingsOverviewQuery(undefined, {
    skip: !token
  });

  const effectiveUser = overview?.user ?? authUser;
  const activeTabParam = useMemo(() => new URLSearchParams(location.search).get("tab"), [location.search]);
  const initialStateTab = (location.state as { tab?: string } | null)?.tab;
  const [tab, setTab] = useState<SettingsTabId>(() => {
    if (isSettingsTabId(activeTabParam)) return activeTabParam;
    if (isSettingsTabId(initialStateTab)) return initialStateTab;
    return "profile";
  });
  const [warmTabs, setWarmTabs] = useState<Set<SettingsTabId>>(() => new Set([tab]));
  const prevTabRef = useRef<SettingsTabId>(tab);
  const tabDirectionRef = useRef<1 | -1>(1);
  const panelStageRef = useRef<HTMLDivElement | null>(null);
  const asideStageRef = useRef<HTMLElement | null>(null);
  const tabNavRef = useRef<HTMLElement | null>(null);
  const tabButtonRefs = useRef<Partial<Record<SettingsTabId, HTMLButtonElement | null>>>({});
  const [tabPill, setTabPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false
  });

  useEffect(() => {
    if (isSettingsTabId(activeTabParam) && activeTabParam !== prevTabRef.current) {
      const prevIdx = SETTINGS_TABS.findIndex((item) => item.id === prevTabRef.current);
      const nextIdx = SETTINGS_TABS.findIndex((item) => item.id === activeTabParam);
      tabDirectionRef.current = nextIdx >= prevIdx ? 1 : -1;
      prevTabRef.current = activeTabParam;
      setWarmTabs((prev) => (prev.has(activeTabParam) ? prev : new Set(prev).add(activeTabParam)));
      setTab(activeTabParam);
    }
  }, [activeTabParam]);

  // Pre-warm remaining settings panels during idle time so switching tabs is instant with zero mount lag.
  useEffect(() => {
    const warmAll = () => {
      setWarmTabs((prev) =>
        prev.size === SETTINGS_TABS.length ? prev : new Set(SETTINGS_TABS.map((item) => item.id))
      );
    };
    const idleApi = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof idleApi.requestIdleCallback === "function") {
      const idleId = idleApi.requestIdleCallback(warmAll, { timeout: 600 });
      return () => idleApi.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(warmAll, 240);
    return () => window.clearTimeout(timer);
  }, []);

  const handleTabChange = useCallback(
    (nextTab: SettingsTabId) => {
      if (nextTab === prevTabRef.current) return;
      const prevIdx = SETTINGS_TABS.findIndex((item) => item.id === prevTabRef.current);
      const nextIdx = SETTINGS_TABS.findIndex((item) => item.id === nextTab);
      tabDirectionRef.current = nextIdx >= prevIdx ? 1 : -1;
      prevTabRef.current = nextTab;

      setWarmTabs((prev) => (prev.has(nextTab) ? prev : new Set(prev).add(nextTab)));
      setTab(nextTab);

      if (typeof window !== "undefined") {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set("tab", nextTab);
        window.history.replaceState(window.history.state, "", `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      }
    },
    []
  );

  useLayoutEffect(() => {
    const syncPill = () => {
      const button = tabButtonRefs.current[tab];
      if (!button) return;
      setTabPill({ left: button.offsetLeft, width: button.offsetWidth, ready: true });
    };
    syncPill();

    const navEl = tabNavRef.current;
    if (!navEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncPill);
    observer.observe(navEl);
    return () => observer.disconnect();
  }, [tab]);

  const didMountTabAnimRef = useRef(false);
  useLayoutEffect(() => {
    if (!didMountTabAnimRef.current) {
      didMountTabAnimRef.current = true;
      return;
    }
    if (reducedMotion) return;

    const offset = tabDirectionRef.current * 18;
    const keyframes: Keyframe[] = [
      { opacity: 0.15, transform: `translate3d(${offset}px, 0, 0)` },
      { opacity: 1, transform: "translate3d(0, 0, 0)" }
    ];
    const timing: KeyframeAnimationOptions = {
      duration: 220,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "none"
    };

    const animations: Animation[] = [];
    if (panelStageRef.current && typeof panelStageRef.current.animate === "function") {
      animations.push(panelStageRef.current.animate(keyframes, timing));
    }
    if (asideStageRef.current && typeof asideStageRef.current.animate === "function") {
      animations.push(
        asideStageRef.current.animate(
          [
            { opacity: 0.25, transform: `translate3d(${offset * 0.65}px, 0, 0)` },
            { opacity: 1, transform: "translate3d(0, 0, 0)" }
          ],
          timing
        )
      );
    }

    return () => {
      animations.forEach((anim) => anim.cancel());
    };
  }, [tab, reducedMotion]);

  const [updateProfile, updateState] = useUpdateProfileMutation();
  const [logoutAll, logoutAllState] = useLogoutAllMutation();
  const [uploadImage, uploadState] = useUploadImageMutation();
  const [updateAppearance, appearanceState] = useUpdateAppearanceMutation();
  const [resetAppearance, resetAppearanceState] = useResetAppearanceMutation();
  const [updatePrivacy, privacyState] = useUpdatePrivacyMutation();
  const [updatePassword, passwordState] = useUpdatePasswordMutation();
  const [revokeSession, revokeSessionState] = useRevokeSessionMutation();
  const [startTwoFactor, startTwoFactorState] = useStartTwoFactorMutation();
  const [enableTwoFactor, enableTwoFactorState] = useEnableTwoFactorMutation();
  const [disableTwoFactor, disableTwoFactorState] = useDisableTwoFactorMutation();
  const [regenerateBackupCodes, backupCodesState] = useRegenerateBackupCodesMutation();
  const [updateRecovery, recoveryState] = useUpdateRecoveryMutation();
  const [resendVerification, resendState] = useResendVerificationMutation();
  const [deleteAccount, deleteState] = useDeleteAccountMutation();

  const [profileForm, setProfileForm] = useState({
    name: "",
    bio: "",
    skills: "",
    interests: "",
    website: "",
    twitter: "",
    linkedin: "",
    github: ""
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });
  const [twoFactorSetup, setTwoFactorSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [deleteForm, setDeleteForm] = useState({ password: "", confirmation: "" });
  const [showEmailVerifyOtp, setShowEmailVerifyOtp] = useState(false);
  const [settingsResendCooldown, setSettingsResendCooldown] = useState(0);
  const [confirmModal, setConfirmModal] = useState<PendingConfirmAction>(null);
  const [optimisticAppearance, setOptimisticAppearance] = useState<Partial<AppearanceSettings> | null>(null);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)").matches : true
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemPrefersDark(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (overview?.user) {
      dispatch(setCurrentUser(overview.user));
    }
  }, [dispatch, overview?.user]);

  useEffect(() => {
    if (!effectiveUser) return;
    setProfileForm({
      name: effectiveUser.name ?? "",
      bio: effectiveUser.bio ?? "",
      skills: effectiveUser.skills?.join(", ") ?? "",
      interests: effectiveUser.interests?.join(", ") ?? "",
      website: effectiveUser.socialLinks?.website ?? "",
      twitter: effectiveUser.socialLinks?.twitter ?? "",
      linkedin: effectiveUser.socialLinks?.linkedin ?? "",
      github: effectiveUser.socialLinks?.github ?? ""
    });
    setRecoveryEmail(effectiveUser.securitySettings?.recoveryEmail ?? "");
  }, [effectiveUser]);

  const appearance = useMemo(
    () =>
      resolveEffectiveAppearance({
        ...(effectiveUser?.appearanceSettings ?? {}),
        ...(optimisticAppearance ?? {}),
        theme
      }),
    [effectiveUser?.appearanceSettings, optimisticAppearance, theme]
  );

  const resolvedDark = appearance.theme === "system" ? systemPrefersDark : appearance.theme === "dark";

  const privacy = useMemo<PrivacySettings>(
    () => ({
      profileVisibility: effectiveUser?.privacySettings?.profileVisibility ?? "public",
      showEmail: effectiveUser?.privacySettings?.showEmail ?? false,
      showJoinDate: effectiveUser?.privacySettings?.showJoinDate ?? true,
      showSocialLinks: effectiveUser?.privacySettings?.showSocialLinks ?? true
    }),
    [effectiveUser?.privacySettings]
  );

  const saveUser = useCallback((updated: typeof effectiveUser) => {
    if (updated) dispatch(setCurrentUser(updated));
  }, [dispatch]);

  const toastError = useCallback(
    (error: unknown, fallback: string) => dispatch(pushToast({ title: getErrorMessage(error, fallback), tone: "error" })),
    [dispatch]
  );

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const updated = await updateProfile({
        name: profileForm.name,
        bio: profileForm.bio,
        skills: parseTags(profileForm.skills),
        interests: parseTags(profileForm.interests),
        socialLinks: {
          website: profileForm.website,
          twitter: profileForm.twitter,
          linkedin: profileForm.linkedin,
          github: profileForm.github
        }
      }).unwrap();
      saveUser({ ...effectiveUser, ...updated });
      dispatch(pushToast({ title: "Profile updated", tone: "success" }));
    } catch (error) {
      toastError(error, "Could not update profile");
    }
  };

  const handleAvatarUpload = async (file: File) => {
    try {
      const result = await uploadImage({ file, context: "avatar" }).unwrap();
      if (effectiveUser && result?.url) {
        saveUser({
          ...effectiveUser,
          avatar: { ...(effectiveUser.avatar ?? {}), url: result.url, secureUrl: result.url }
        });
      }
      dispatch(pushToast({ title: "Avatar uploaded", tone: "success" }));
    } catch (error) {
      toastError(error, "Avatar upload failed");
    }
  };

  const appearanceContextRef = useRef({ effectiveUser, optimisticAppearance, theme });
  appearanceContextRef.current = { effectiveUser, optimisticAppearance, theme };

  const handlePatchAppearance = useCallback(
    async (patch: Partial<AppearanceSettings>) => {
      const { effectiveUser: currentUser, optimisticAppearance: currentOptimistic, theme: currentTheme } =
        appearanceContextRef.current;

      const isColorOrThemeChange = Boolean(
        patch.theme || patch.surfacePalette || patch.accentColor || patch.highContrast !== undefined
      );
      if (isColorOrThemeChange) {
        triggerThemeTransition();
      }

      const nextOptimistic = { ...(currentOptimistic ?? {}), ...patch };
      setOptimisticAppearance(nextOptimistic);

      if (patch.theme) {
        dispatch(setTheme(patch.theme));
      }

      const previewMerged = resolveEffectiveAppearance({
        ...(currentUser?.appearanceSettings ?? {}),
        ...nextOptimistic,
        theme: patch.theme ?? currentTheme
      });
      applyAppearanceToDocument(previewMerged);
      writeCachedAppearance(currentUser?._id, previewMerged);

      try {
        const updated = await updateAppearance(patch).unwrap();
        setOptimisticAppearance(null);
        saveUser(updated);
        writeCachedAppearance(updated._id, resolveEffectiveAppearance(updated.appearanceSettings));
      } catch (error) {
        setOptimisticAppearance(null);
        toastError(error, "Could not save appearance settings");
      }
    },
    [dispatch, saveUser, toastError, updateAppearance]
  );

  const handleRequestResetAppearance = useCallback(() => {
    setConfirmModal("reset_appearance");
  }, []);

  const handleConfirmResetAppearance = async () => {
    setConfirmModal(null);
    triggerThemeTransition();
    try {
      const updated = await resetAppearance().unwrap();
      setOptimisticAppearance(null);
      saveUser(updated);
      const nextTheme = updated.appearanceSettings?.theme ?? "system";
      dispatch(setTheme(nextTheme));
      const resolved = resolveEffectiveAppearance(updated.appearanceSettings);
      applyAppearanceToDocument(resolved);
      writeCachedAppearance(updated._id, resolved);
      dispatch(pushToast({ title: "Appearance reset to defaults", tone: "success" }));
    } catch (error) {
      toastError(error, "Could not reset appearance");
    }
  };

  const handlePatchPrivacy = async (patch: Partial<PrivacySettings>) => {
    try {
      const updated = await updatePrivacy(patch).unwrap();
      saveUser(updated);
      dispatch(pushToast({ title: "Privacy updated", tone: "success" }));
    } catch (error) {
      toastError(error, "Could not update privacy settings");
    }
  };

  const handleSavePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      dispatch(pushToast({ title: "New passwords do not match", tone: "error" }));
      return;
    }
    try {
      await updatePassword(passwordForm).unwrap();
      clearUserScopedStorage();
      dispatch(logout());
      dispatch(baseApi.util.resetApiState());
      dispatch(pushToast({ title: "Password updated. Please sign in again.", tone: "success" }));
      navigate("/login");
    } catch (error) {
      toastError(error, "Could not update password");
    }
  };

  const handleConfirmLogoutAll = async () => {
    setConfirmModal(null);
    try {
      await logoutAll().unwrap();
      clearUserScopedStorage();
      dispatch(logout());
      dispatch(baseApi.util.resetApiState());
      dispatch(pushToast({ title: "Signed out of all devices", tone: "success" }));
      navigate("/login");
    } catch (error) {
      toastError(error, "Could not sign out of all devices");
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setConfirmModal(null);
    try {
      await deleteAccount(deleteForm).unwrap();
      clearUserScopedStorage();
      dispatch(logout());
      dispatch(baseApi.util.resetApiState());
      dispatch(pushToast({ title: "Account permanently deleted", tone: "success" }));
      navigate("/");
    } catch (error) {
      toastError(error, "Could not delete account");
    }
  };

  const handleExportData = async (format: "json" | "csv") => {
    try {
      const response = await fetch(`/api/v1/settings/export?format=${format}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!response.ok) throw new Error("Export failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `upwrite-export.${format}`;
      link.click();
      URL.revokeObjectURL(url);
      dispatch(pushToast({ title: `${format.toUpperCase()} export downloaded`, tone: "success" }));
    } catch (error) {
      toastError(error, "Could not export data");
    }
  };

  const handleCopyProfileUrl = async () => {
    if (!effectiveUser) return;
    const url = `${window.location.origin}/profile/${effectiveUser.username}`;
    try {
      await navigator.clipboard.writeText(url);
      dispatch(pushToast({ title: "Profile link copied", tone: "success" }));
    } catch {
      dispatch(pushToast({ title: url, tone: "info" }));
    }
  };

  if (!effectiveUser) return null;

  const activeTabMeta = SETTINGS_TABS.find((item) => item.id === tab) ?? SETTINGS_TABS[0];
  const avatarSrc = effectiveUser.avatar?.secureUrl ?? effectiveUser.avatar?.url;
  const skillTags = parseTags(profileForm.skills);
  const activeSessions = overview?.sessions ?? [];
  const securityChecklist = [
    { label: "Password protected", ok: true },
    { label: "Email verified", ok: Boolean(effectiveUser.emailVerified) },
    { label: "Two-factor auth", ok: Boolean(effectiveUser.securitySettings?.twoFactorEnabled) },
    { label: "Recovery email set", ok: Boolean(effectiveUser.securitySettings?.recoveryEmail) }
  ];

  return (
    <div className="app-fluid-page mx-auto w-full space-y-6">
      {/* Structured Workspace Header & Category Switcher */}
      <header className="surface rounded-xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
              Workspace Settings
            </p>
            <h1 className="type-page-title mt-1 text-content-primary">{activeTabMeta.label}</h1>
            <p className="mt-1 text-sm text-content-secondary">{activeTabMeta.subtitle}</p>
          </div>
          <Link
            to={`/profile/${effectiveUser.username}`}
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-subtle bg-surface-subtle px-3 py-1.5 text-xs font-medium text-content-secondary transition-colors hover:border-default hover:text-content-primary"
          >
            <span>View public profile</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <nav
          ref={tabNavRef}
          aria-label="Settings sections"
          className="relative mt-5 flex items-center gap-1.5 overflow-x-auto rounded-lg border border-subtle bg-surface-subtle p-1"
        >
          {tabPill.ready ? (
            <span
              aria-hidden="true"
              style={{
                width: `${tabPill.width}px`,
                transform: `translate3d(${tabPill.left}px, 0, 0)`
              }}
              className={cn(
                "pointer-events-none absolute left-0 top-1 bottom-1 rounded-md border border-subtle bg-surface shadow-panel will-change-transform",
                reducedMotion
                  ? "transition-none"
                  : "transition-[transform,width] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              )}
            />
          ) : null}
          {SETTINGS_TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabButtonRefs.current[item.id] = node;
                }}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => handleTabChange(item.id)}
                className={cn(
                  "relative z-10 inline-flex shrink-0 items-center gap-2 rounded-md border border-transparent px-3.5 py-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm",
                  active ? "text-content-primary" : "text-content-muted hover:text-content-primary",
                  !tabPill.ready && active && "border-subtle bg-surface shadow-panel"
                )}
              >
                <Icon
                  className={cn("h-4 w-4 transition-colors duration-150", active ? "text-content-accent" : "text-content-muted")}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {overviewLoading ? (
        <div className="surface h-20 animate-pulse rounded-xl" aria-label="Loading settings" />
      ) : null}

      {overviewError ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-content-primary">
          Some live account telemetry could not refresh right now. Visual and profile preferences remain editable.
        </div>
      ) : null}

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 overflow-x-clip lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div ref={panelStageRef} className="min-w-0">
            {warmTabs.has("profile") ? (
              <form
                onSubmit={handleSaveProfile}
                hidden={tab !== "profile"}
                style={{ contain: "layout style" }}
                className="space-y-6"
              >
                <SettingsSection
                  icon={<UserRound className="h-4 w-4" />}
                  title="Identity & Avatar"
                  description="How writers and readers see you across articles, comments, and search."
                >
                  <div className="py-5">
                    <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                      <div className="flex items-center gap-4">
                        <Avatar src={avatarSrc} name={profileForm.name || effectiveUser.name} size="xl" />
                        <div className="sm:hidden">
                          <p className="text-sm font-semibold text-content-primary">
                            {profileForm.name || effectiveUser.name}
                          </p>
                          <p className="text-xs text-content-muted">@{effectiveUser.username}</p>
                        </div>
                      </div>
                      <UploadDropzone
                        label="Upload a new profile photo (PNG, JPG, WebP)"
                        onFile={handleAvatarUpload}
                        loading={uploadState.isLoading}
                      />
                    </div>
                  </div>
                  <div className="space-y-4 py-5">
                    <Input
                      label="Display name"
                      value={profileForm.name}
                      onChange={(event) => setProfileForm({ ...profileForm, name: event.target.value })}
                      required
                      minLength={2}
                      maxLength={80}
                    />
                    <div>
                      <Textarea
                        label="Bio"
                        value={profileForm.bio}
                        onChange={(event) => setProfileForm({ ...profileForm, bio: event.target.value })}
                        maxLength={280}
                        placeholder="Share what you write about, build, or explore..."
                      />
                      <p className="mt-1 text-right text-[11px] tabular-nums text-content-muted">
                        {profileForm.bio.length} / 280
                      </p>
                    </div>
                  </div>
                </SettingsSection>

                <SettingsSection
                  icon={<Sparkles className="h-4 w-4" />}
                  title="Skills & Interests"
                  description="Comma-separated topics help personalize discovery and reader context."
                >
                  <div className="space-y-4 py-5">
                    <Input
                      label="Skills"
                      value={profileForm.skills}
                      placeholder="React, TypeScript, System Design"
                      onChange={(event) => setProfileForm({ ...profileForm, skills: event.target.value })}
                    />
                    <Input
                      label="Interests"
                      value={profileForm.interests}
                      placeholder="Product Engineering, Writing, AI"
                      onChange={(event) => setProfileForm({ ...profileForm, interests: event.target.value })}
                    />
                  </div>
                </SettingsSection>

                <SettingsSection
                  icon={<AtSign className="h-4 w-4" />}
                  title="Social Links"
                  description="Displayed on your public author profile when enabled in Account privacy."
                  action={
                    <Button type="submit" size="sm" loading={updateState.isLoading}>
                      Save profile
                    </Button>
                  }
                >
                  <div className="grid gap-4 py-5 sm:grid-cols-2">
                    <Input
                      label="Website"
                      placeholder="https://yoursite.com"
                      value={profileForm.website}
                      onChange={(event) => setProfileForm({ ...profileForm, website: event.target.value })}
                    />
                    <Input
                      label="Twitter / X"
                      placeholder="https://x.com/handle"
                      value={profileForm.twitter}
                      onChange={(event) => setProfileForm({ ...profileForm, twitter: event.target.value })}
                    />
                    <Input
                      label="LinkedIn"
                      placeholder="https://linkedin.com/in/handle"
                      value={profileForm.linkedin}
                      onChange={(event) => setProfileForm({ ...profileForm, linkedin: event.target.value })}
                    />
                    <Input
                      label="GitHub"
                      placeholder="https://github.com/handle"
                      value={profileForm.github}
                      onChange={(event) => setProfileForm({ ...profileForm, github: event.target.value })}
                    />
                  </div>
                </SettingsSection>
              </form>
            ) : null}

            {warmTabs.has("appearance") ? (
              <div
                hidden={tab !== "appearance"}
                style={{ contain: "layout style" }}
                className="space-y-6"
              >
                <div className="lg:hidden">
                  <AppearanceLivePreview
                    appearance={appearance}
                    resolvedDark={resolvedDark}
                    authorName={effectiveUser.name}
                  />
                </div>
                <AppearanceCustomizer
                  appearance={appearance}
                  resolvedDark={resolvedDark}
                  saving={appearanceState.isLoading}
                  resetting={resetAppearanceState.isLoading}
                  onUpdate={handlePatchAppearance}
                  onRequestReset={handleRequestResetAppearance}
                />
              </div>
            ) : null}

            {warmTabs.has("account") ? (
              <div
                hidden={tab !== "account"}
                style={{ contain: "layout style" }}
                className="space-y-6"
              >
                <SettingsSection
                  icon={<Mail className="h-4 w-4" />}
                  title="Account Identity"
                  description="Your registered handle, verification state, and profile URL."
                >
                  <SettingsRow
                    title="Email address"
                    description={effectiveUser.email ?? "Not provided"}
                  >
                    {effectiveUser.emailVerified ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-subtle px-3 py-1 text-xs font-medium text-content-accent">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Verified
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setShowEmailVerifyOtp((prev) => !prev)}
                        >
                          {showEmailVerifyOtp ? "Hide code input" : "Enter code"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          loading={resendState.isLoading}
                          onClick={() =>
                            resendVerification()
                              .unwrap()
                              .then((res) => {
                                setSettingsResendCooldown(res.cooldownSeconds || 60);
                                setShowEmailVerifyOtp(true);
                                dispatch(pushToast({ title: "Verification code sent", tone: "success" }));
                              })
                              .catch((error) => toastError(error, "Could not send verification code"))
                          }
                        >
                          Resend code
                        </Button>
                      </div>
                    )}
                  </SettingsRow>
                  {!effectiveUser.emailVerified && showEmailVerifyOtp ? (
                    <div className="border-t border-subtle py-4">
                      <div className="rounded-xl border border-subtle bg-surface-subtle p-4">
                        <EmailVerificationOtpForm
                          compact
                          email={effectiveUser.email}
                          initialCooldownSeconds={settingsResendCooldown}
                          onVerified={(verifiedUser) => {
                            saveUser(verifiedUser);
                            setShowEmailVerifyOtp(false);
                          }}
                        />
                      </div>
                    </div>
                  ) : null}
                  <SettingsRow title="Username" description={`@${effectiveUser.username}`}>
                    <span className="rounded-md border border-subtle bg-surface-subtle px-2.5 py-1 font-mono text-xs text-content-secondary">
                      @{effectiveUser.username}
                    </span>
                  </SettingsRow>
                  <SettingsRow
                    title="Member since"
                    description={effectiveUser.createdAt ? formatDate(effectiveUser.createdAt) : "Unknown"}
                  >
                    <span className="text-xs text-content-muted">Active workspace</span>
                  </SettingsRow>
                  <SettingsRow title="Profile URL" description={`/profile/${effectiveUser.username}`}>
                    <Button type="button" size="sm" variant="secondary" onClick={handleCopyProfileUrl}>
                      <Copy className="h-3.5 w-3.5" />
                      Copy link
                    </Button>
                  </SettingsRow>
                </SettingsSection>

                <SettingsSection
                  icon={<ShieldCheck className="h-4 w-4" />}
                  title="Privacy Controls"
                  description="Control what visitors can see on your public creator profile."
                >
                  <SettingsRow
                    title="Profile visibility"
                    description="Choose whether your profile appears to everyone or stays private."
                  >
                    <SegmentedControl
                      ariaLabel="Profile visibility"
                      layoutGroupId="settings-privacy-visibility"
                      value={privacy.profileVisibility}
                      onChange={(profileVisibility) => handlePatchPrivacy({ profileVisibility })}
                      options={[
                        { value: "public", label: "Public" },
                        { value: "private", label: "Private" }
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow title="Show email" description="Display your email address on your public profile.">
                    <SettingsToggle
                      label="Show email"
                      checked={privacy.showEmail}
                      disabled={privacyState.isLoading}
                      onChange={(showEmail) => handlePatchPrivacy({ showEmail })}
                    />
                  </SettingsRow>
                  <SettingsRow title="Show join date" description="Display the month and year you joined Upwrite.">
                    <SettingsToggle
                      label="Show join date"
                      checked={privacy.showJoinDate}
                      disabled={privacyState.isLoading}
                      onChange={(showJoinDate) => handlePatchPrivacy({ showJoinDate })}
                    />
                  </SettingsRow>
                  <SettingsRow title="Show social links" description="Include website, GitHub, LinkedIn, and Twitter links.">
                    <SettingsToggle
                      label="Show social links"
                      checked={privacy.showSocialLinks}
                      disabled={privacyState.isLoading}
                      onChange={(showSocialLinks) => handlePatchPrivacy({ showSocialLinks })}
                    />
                  </SettingsRow>
                </SettingsSection>

                <SettingsSection
                  icon={<Download className="h-4 w-4" />}
                  title="Data Portability"
                  description="Download a full copy of your profile, articles, and learning data anytime."
                >
                  <SettingsRow
                    title="Export account archive"
                    description="Available in machine-readable JSON or spreadsheet-ready CSV."
                  >
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="secondary" onClick={() => handleExportData("json")}>
                        <Download className="h-3.5 w-3.5" />
                        Export JSON
                      </Button>
                      <Button type="button" size="sm" variant="secondary" onClick={() => handleExportData("csv")}>
                        <Download className="h-3.5 w-3.5" />
                        Export CSV
                      </Button>
                    </div>
                  </SettingsRow>
                </SettingsSection>
              </div>
            ) : null}

            {warmTabs.has("security") ? (
              <div
                hidden={tab !== "security"}
                style={{ contain: "layout style" }}
                className="space-y-6"
              >
                <SettingsSection
                  icon={<KeyRound className="h-4 w-4" />}
                  title="Password"
                  description="Changing your password signs out existing sessions on other devices."
                >
                  <form onSubmit={handleSavePassword} className="space-y-4 py-5">
                    <Input
                      label="Current password"
                      type="password"
                      value={passwordForm.currentPassword}
                      onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })}
                      required
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label="New password"
                        type="password"
                        value={passwordForm.newPassword}
                        onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })}
                        required
                      />
                      <Input
                        label="Confirm password"
                        type="password"
                        value={passwordForm.confirmPassword}
                        onChange={(event) => setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })}
                        required
                      />
                    </div>
                    <Button type="submit" loading={passwordState.isLoading}>
                      Update password
                    </Button>
                  </form>
                </SettingsSection>

                <SettingsSection
                  icon={<Laptop className="h-4 w-4" />}
                  title="Active Devices & Sessions"
                  description="Review browsers currently signed into your account."
                  action={
                    activeSessions.length ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        loading={logoutAllState.isLoading}
                        onClick={() => setConfirmModal("logout_all")}
                      >
                        Log out all
                      </Button>
                    ) : null
                  }
                >
                  {activeSessions.length ? (
                    activeSessions.map((session) => (
                      <SettingsRow
                        key={session.id}
                        title={`${session.device} · ${session.browser}`}
                        description={`${session.os} · ${session.location ?? "Location unavailable"} · Last active ${
                          session.lastActiveAt ? formatDate(session.lastActiveAt) : "Unknown"
                        }`}
                      >
                        {session.current ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-subtle px-3 py-1 text-xs font-medium text-content-accent">
                            Current device
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={revokeSessionState.isLoading}
                            onClick={() =>
                              revokeSession(session.id)
                                .unwrap()
                                .then(() => dispatch(pushToast({ title: "Session logged out", tone: "success" })))
                                .catch((error) => toastError(error, "Could not log out session"))
                            }
                          >
                            Log out
                          </Button>
                        )}
                      </SettingsRow>
                    ))
                  ) : (
                    <div className="py-5 text-sm text-content-muted">No other active device sessions detected.</div>
                  )}
                </SettingsSection>

                <SettingsSection
                  icon={<Lock className="h-4 w-4" />}
                  title="Two-Factor Authentication"
                  description="Require a time-based 6-digit authenticator code when signing in."
                  action={
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                        effectiveUser.securitySettings?.twoFactorEnabled
                          ? "bg-accent-subtle text-content-accent"
                          : "border border-subtle bg-surface-subtle text-content-muted"
                      )}
                    >
                      {effectiveUser.securitySettings?.twoFactorEnabled ? "Enabled" : "Not enabled"}
                    </span>
                  }
                >
                  <div className="space-y-4 py-5">
                    {!effectiveUser.securitySettings?.twoFactorEnabled ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          loading={startTwoFactorState.isLoading}
                          onClick={async () => {
                            try {
                              setTwoFactorSetup(await startTwoFactor().unwrap());
                            } catch (error) {
                              toastError(error, "Could not start two-factor setup");
                            }
                          }}
                        >
                          Start authenticator setup
                        </Button>
                        {twoFactorSetup ? (
                          <div className="space-y-4 rounded-xl border border-subtle bg-surface-subtle p-4">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-wide text-content-muted">
                                Manual setup key
                              </p>
                              <p className="mt-1 break-all font-mono text-sm text-content-primary">
                                {twoFactorSetup.secret}
                              </p>
                              <p className="mt-2 break-all text-xs text-content-muted">{twoFactorSetup.otpauthUrl}</p>
                            </div>
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                              <div className="flex-1">
                                <Input
                                  label="6-digit authenticator code"
                                  value={twoFactorCode}
                                  placeholder="000000"
                                  onChange={(event) => setTwoFactorCode(event.target.value)}
                                  maxLength={6}
                                />
                              </div>
                              <Button
                                type="button"
                                loading={enableTwoFactorState.isLoading}
                                onClick={async () => {
                                  try {
                                    const result = await enableTwoFactor({
                                      secret: twoFactorSetup.secret,
                                      token: twoFactorCode
                                    }).unwrap();
                                    saveUser(result.user);
                                    setBackupCodes(result.backupCodes);
                                    setTwoFactorSetup(null);
                                    setTwoFactorCode("");
                                    dispatch(pushToast({ title: "Two-factor enabled", tone: "success" }));
                                  } catch (error) {
                                    toastError(error, "Could not verify code");
                                  }
                                }}
                              >
                                Verify & enable
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="space-y-3">
                        <Input
                          label="Confirm your password to manage two-factor"
                          type="password"
                          value={passwordConfirm}
                          onChange={(event) => setPasswordConfirm(event.target.value)}
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={backupCodesState.isLoading}
                            onClick={async () => {
                              try {
                                const result = await regenerateBackupCodes({ password: passwordConfirm }).unwrap();
                                setBackupCodes(result.backupCodes);
                                dispatch(pushToast({ title: "Backup codes regenerated", tone: "success" }));
                              } catch (error) {
                                toastError(error, "Could not regenerate backup codes");
                              }
                            }}
                          >
                            <RefreshCcw className="h-3.5 w-3.5" />
                            Regenerate backup codes
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            loading={disableTwoFactorState.isLoading}
                            onClick={async () => {
                              try {
                                const updated = await disableTwoFactor({ password: passwordConfirm }).unwrap();
                                saveUser(updated);
                                setPasswordConfirm("");
                                dispatch(pushToast({ title: "Two-factor disabled", tone: "success" }));
                              } catch (error) {
                                toastError(error, "Could not disable two-factor");
                              }
                            }}
                          >
                            Disable two-factor
                          </Button>
                        </div>
                      </div>
                    )}

                    {backupCodes.length ? (
                      <div className="rounded-xl border border-accent/40 bg-accent-subtle p-4">
                        <p className="text-xs font-semibold text-content-accent">
                          Save these one-time recovery codes in a safe place:
                        </p>
                        <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-xs text-content-primary sm:grid-cols-5">
                          {backupCodes.map((code) => (
                            <span key={code} className="rounded-md border border-subtle bg-surface px-2 py-1 text-center">
                              {code}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </SettingsSection>

                <SettingsSection
                  icon={<ShieldAlert className="h-4 w-4" />}
                  title="Recovery & Security Alerts"
                  description="Set a backup recovery address and choose how security alerts reach you."
                >
                  <div className="flex flex-col gap-3 py-5 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Input
                        label="Recovery email"
                        value={recoveryEmail}
                        placeholder="backup@domain.com"
                        onChange={(event) => setRecoveryEmail(event.target.value)}
                      />
                    </div>
                    <Button
                      type="button"
                      loading={recoveryState.isLoading}
                      onClick={async () => {
                        try {
                          saveUser(await updateRecovery({ recoveryEmail }).unwrap());
                          dispatch(pushToast({ title: "Recovery email saved", tone: "success" }));
                        } catch (error) {
                          toastError(error, "Could not save recovery email");
                        }
                      }}
                    >
                      Save recovery email
                    </Button>
                  </div>
                  <SettingsRow title="Email alerts" description="Receive alerts for logins from unrecognized devices.">
                    <SettingsToggle
                      label="Email alerts"
                      checked={effectiveUser.securitySettings?.emailAlerts ?? true}
                      onChange={(emailAlerts) =>
                        updateRecovery({ emailAlerts })
                          .unwrap()
                          .then(saveUser)
                          .catch((error) => toastError(error, "Could not save alerts"))
                      }
                    />
                  </SettingsRow>
                  <SettingsRow
                    title="In-app notifications"
                    description="Show security notices directly inside Upwrite notifications."
                  >
                    <SettingsToggle
                      label="In-app notifications"
                      checked={effectiveUser.securitySettings?.inAppNotifications ?? true}
                      onChange={(inAppNotifications) =>
                        updateRecovery({ inAppNotifications })
                          .unwrap()
                          .then(saveUser)
                          .catch((error) => toastError(error, "Could not save notifications"))
                      }
                    />
                  </SettingsRow>
                </SettingsSection>

                <SettingsSection
                  icon={<Activity className="h-4 w-4" />}
                  title="Recent Security Activity"
                  description="Latest sign-ins and account protection events."
                >
                  {overview?.activity?.length ? (
                    overview.activity.slice(0, 8).map((event) => (
                      <SettingsRow
                        key={event.id}
                        title={SECURITY_EVENT_LABELS[event.type] ?? event.type.replace(/_/g, " ")}
                        description={`${event.device ?? "Device"} · ${event.browser ?? "Browser"} · ${
                          event.location ?? "Location unavailable"
                        }`}
                      >
                        <span className="text-xs tabular-nums text-content-muted">
                          {event.time ? formatDate(event.time) : ""}
                        </span>
                      </SettingsRow>
                    ))
                  ) : (
                    <div className="py-5 text-sm text-content-muted">No recent security events recorded.</div>
                  )}
                </SettingsSection>

                <SettingsSection
                  tone="danger"
                  icon={<Trash2 className="h-4 w-4" />}
                  title="Danger Zone"
                  description="Permanently delete your account, drafts, articles, and reading history."
                >
                  <div className="space-y-4 py-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label="Current password"
                        type="password"
                        value={deleteForm.password}
                        onChange={(event) => setDeleteForm({ ...deleteForm, password: event.target.value })}
                      />
                      <Input
                        label="Type DELETE MY ACCOUNT"
                        value={deleteForm.confirmation}
                        placeholder="DELETE MY ACCOUNT"
                        onChange={(event) => setDeleteForm({ ...deleteForm, confirmation: event.target.value })}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="danger"
                      loading={deleteState.isLoading}
                      disabled={!deleteForm.password || deleteForm.confirmation !== "DELETE MY ACCOUNT"}
                      onClick={() => setConfirmModal("delete_account")}
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete account permanently
                    </Button>
                  </div>
                </SettingsSection>
              </div>
            ) : null}
        </div>

        {/* Contextual Right Inspector Rail (Useful on every tab) */}
        <aside ref={asideStageRef} className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {tab === "profile" ? (
            <>
              <PortfolioSettingsSection />
              <div className="surface-elevated rounded-xl p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-content-accent">
                Public card preview
              </p>
              <div className="mt-4 flex items-center gap-3">
                <Avatar src={avatarSrc} name={profileForm.name || effectiveUser.name} size="lg" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-content-primary">
                    {profileForm.name || effectiveUser.name}
                  </p>
                  <p className="truncate text-xs text-content-muted">@{effectiveUser.username}</p>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-content-secondary">
                {profileForm.bio || "Add a short bio so readers know what topics and craft you focus on."}
              </p>
              {skillTags.length ? (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {skillTags.slice(0, 6).map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-subtle bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-content-secondary"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            </>
          ) : null}

          {tab === "appearance" ? (
            <div className="hidden lg:block">
              <AppearanceLivePreview
                appearance={appearance}
                resolvedDark={resolvedDark}
                authorName={effectiveUser.name}
              />
            </div>
          ) : null}

          {tab === "account" ? (
            <div className="surface-elevated space-y-4 rounded-xl p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-content-accent">
                Account overview
              </p>
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-content-muted">Email status</span>
                  <span className="font-medium text-content-primary">
                    {effectiveUser.emailVerified ? "Verified" : "Unverified"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-content-muted">Profile visibility</span>
                  <span className="capitalize font-medium text-content-primary">{privacy.profileVisibility}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-content-muted">Theme mode</span>
                  <span className="capitalize font-medium text-content-accent">{appearance.theme}</span>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => handleTabChange("security")}
              >
                Review account security
              </Button>
            </div>
          ) : null}

          {tab === "security" ? (
            <div className="surface-elevated space-y-4 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-content-accent">
                  Security posture
                </p>
                <span className="text-xs font-semibold tabular-nums text-content-secondary">
                  {securityChecklist.filter((item) => item.ok).length}/{securityChecklist.length}
                </span>
              </div>
              <ul className="space-y-2.5">
                {securityChecklist.map((item) => (
                  <li key={item.label} className="flex items-center justify-between text-xs">
                    <span className="text-content-secondary">{item.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-medium",
                        item.ok
                          ? "bg-accent-subtle text-content-accent"
                          : "border border-subtle bg-surface-subtle text-content-muted"
                      )}
                    >
                      {item.ok ? "Active" : "Needs attention"}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="border-t border-subtle pt-3 text-xs text-content-muted">
                {activeSessions.length} active device{activeSessions.length === 1 ? "" : "s"} currently connected.
              </p>
            </div>
          ) : null}
        </aside>
      </div>

      {/* Accessible Confirmation Dialogs (replaces native browser confirm()) */}
      <ModalDialog
        open={confirmModal === "reset_appearance"}
        onClose={() => setConfirmModal(null)}
        eyebrow="Appearance"
        title="Reset appearance to defaults?"
        description="This restores Upwrite's default System theme, Botanical Charcoal palette, Mint accent, balanced corners, and typography settings."
      >
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmModal(null)}>
            Cancel
          </Button>
          <Button type="button" size="sm" loading={resetAppearanceState.isLoading} onClick={handleConfirmResetAppearance}>
            Reset defaults
          </Button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={confirmModal === "logout_all"}
        onClose={() => setConfirmModal(null)}
        eyebrow="Security"
        title="Sign out of all devices?"
        description="Every active session, including this browser, will be signed out immediately."
      >
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmModal(null)}>
            Cancel
          </Button>
          <Button type="button" variant="danger" size="sm" loading={logoutAllState.isLoading} onClick={handleConfirmLogoutAll}>
            Log out everywhere
          </Button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={confirmModal === "delete_account"}
        onClose={() => setConfirmModal(null)}
        eyebrow="Danger zone"
        title="Permanently delete your account?"
        description="This cannot be undone. Your profile, published work, drafts, and saved library items will be removed."
      >
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmModal(null)}>
            Keep account
          </Button>
          <Button type="button" variant="danger" size="sm" loading={deleteState.isLoading} onClick={handleConfirmDeleteAccount}>
            Delete forever
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
