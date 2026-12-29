import { ArrowLeft, ChevronDown, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, PenSquare, Settings, Sun, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { BrandLogo } from "../../components/brand/BrandLogo";
import { Avatar } from "../../components/ui/Avatar";
import { adminApi, useStudioSummaryQuery, type MailSummary } from "../../features/admin/adminApi";
import { useCommunicationsSummaryQuery } from "../../features/admin/communicationsApi";
import { useSubmissionsSummaryQuery } from "../../features/admin/submissionsApi";
import { useTicketSummaryQuery } from "../../features/admin/ticketApi";
import { useLogoutUserMutation } from "../../features/auth/authApi";
import { logout } from "../../features/auth/authSlice";
import { pushToast, toggleTheme } from "../../features/ui/uiSlice";
import { clearUserScopedStorage } from "../../utils/userLocalData";
import { findFolder, folderPath, formatCount, navGroups } from "./studioNavigation";
import { StudioIconButton } from "./StudioUi";
import { SupportComposerModal } from "./SupportComposerModal";
import { ticketNavigation, ticketRoot } from "./ticketNavigation";
import "./studio.css";
import "./tickets.css";

export type StudioContext = {
  summary?: MailSummary;
  summaryFailed: boolean;
  fetchingSummary: boolean;
  refreshSummary: () => void;
  search: string;
  setSearch: (value: string) => void;
  ticketSearch: string;
  setTicketSearch: (value: string) => void;
};

export const useStudioContext = () => useOutletContext<StudioContext>();

export default function AdminLayout() {
  const user = useAppSelector((state) => state.auth.user);
  const theme = useAppSelector((state) => state.ui.theme);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [ticketSearch, setTicketSearch] = useState("");
  const [signOut, signingOut] = useLogoutUserMutation();
  const account = useRef<HTMLDetailsElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const { data, isError, isFetching, refetch } = useStudioSummaryQuery(undefined, {
    pollingInterval: 15000,
    skipPollingIfUnfocused: true
  });
  const commSummary = useCommunicationsSummaryQuery(undefined, {
    pollingInterval: 15000,
    skipPollingIfUnfocused: true
  });
  const submissionsSummary = useSubmissionsSummaryQuery(undefined, {
    pollingInterval: 15000,
    skipPollingIfUnfocused: true
  });
  const folder = findFolder(pathname.split("/")[2] ?? "");
  const onTicketPage = pathname === ticketRoot || pathname.startsWith(`${ticketRoot}/`);
  const ticketSummary = useTicketSummaryQuery(undefined, { pollingInterval: 15000, skipPollingIfUnfocused: true });

  useEffect(() => {
    if (!mobileOpen) return;
    const frame = requestAnimationFrame(() => {
      const menu = navigation.current;
      (menu?.querySelector<HTMLAnchorElement>('nav a[aria-current="page"]') ??
        menu?.querySelector<HTMLAnchorElement>("nav a"))?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
    if (account.current) account.current.open = false;
  }, [pathname]);

  useEffect(() => {
    // A document restored from the back-forward cache needs a fresh session check.
    const hidePrivateContent = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      document.documentElement.dataset.studioSuspended = "true";
      for (const request of [
        ...dispatch(adminApi.util.getRunningQueriesThunk()),
        ...dispatch(adminApi.util.getRunningMutationsThunk())
      ]) request.abort();
      dispatch(adminApi.util.resetApiState());
    };
    const revalidate = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pagehide", hidePrivateContent);
    window.addEventListener("pageshow", revalidate);
    return () => {
      window.removeEventListener("pagehide", hidePrivateContent);
      window.removeEventListener("pageshow", revalidate);
      delete document.documentElement.dataset.studioSuspended;
    };
  }, [dispatch]);

  useEffect(() => {
    const closeAccount = (event: PointerEvent) => {
      if (account.current && event.target instanceof Node && !account.current.contains(event.target)) {
        account.current.open = false;
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (account.current?.open) {
        account.current.open = false;
        account.current.querySelector("summary")?.focus();
      } else if (mobileOpen) {
        setMobileOpen(false);
        mobileToggle.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeAccount);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", closeAccount);
      document.removeEventListener("keydown", escape);
    };
  }, [mobileOpen]);

  const handleLogout = async () => {
    try {
      await signOut().unwrap();
    } catch {
      dispatch(pushToast({ title: "Could not confirm server sign-out", tone: "error" }));
    }
    clearUserScopedStorage();
    dispatch(logout());
    navigate("/login", { replace: true });
  };

  const context: StudioContext = {
    summary: data, summaryFailed: isError, fetchingSummary: isFetching, refreshSummary: refetch, search, setSearch,
    ticketSearch, setTicketSearch
  };

  return (
    <div className="upwrite-admin" data-collapsed={collapsed} data-mobile-open={mobileOpen}>
      <a className="studio-skip" href="#studio-main">Skip to Studio content</a>
      <aside className="studio-sidebar" id="studio-navigation" ref={navigation}>
        <div className="studio-brand-row">
          <Link className="studio-brand" to="/admin" aria-label="Upwrite Studio overview">
            <BrandLogo linked={false} showName={false} size="sm" />
            <span className="studio-brand-text">Upwrite <strong>Studio</strong></span>
          </Link>
          <StudioIconButton
            icon={collapsed ? PanelLeftOpen : PanelLeftClose}
            label={collapsed ? "Expand navigation" : "Collapse navigation"}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          />
        </div>
        <div className="studio-compose-rail">
          <button
            type="button"
            className="studio-button studio-button-primary studio-compose-trigger"
            title={collapsed ? "Compose email" : undefined}
            aria-label="Compose email"
            onClick={() => {
              setMobileOpen(false);
              setComposeOpen(true);
            }}
          >
            <PenSquare size={16} aria-hidden="true" />
            <span className="studio-nav-text">Compose</span>
          </button>
        </div>
        <nav className="studio-navigation" aria-label="Studio navigation">
          {navGroups.map((group) => (
            <div className="studio-nav-group" key={group.label}>
              <p className="studio-nav-caption">{group.label}</p>
              {group.folders.map((item) => {
                const countValue = data && item.count ? item.count(data, commSummary.data, submissionsSummary.data) : undefined;
                return (
                  <NavLink
                    key={item.id}
                    to={folderPath(item.id)}
                    end={!item.id}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                    onClick={() => setMobileOpen(false)}
                  >
                    <item.icon size={17} aria-hidden="true" />
                    <span className="studio-nav-text">{item.label}</span>
                    {countValue !== undefined && (
                      <span className="studio-nav-count" aria-hidden="true">{formatCount(countValue)}</span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
          <div className="studio-nav-group">
            <p className="studio-nav-caption">Tickets</p>
            {ticketNavigation.map(({ label, to, icon: Icon, ...item }) => {
              const count = "status" in item ? ticketSummary.data?.statuses[item.status] : ticketSummary.data?.total;
              return (
                <NavLink key={to} to={to} end title={collapsed ? label : undefined} aria-label={label} onClick={() => setMobileOpen(false)}>
                  <Icon size={17} aria-hidden="true" />
                  <span className="studio-nav-text">{label}</span>
                  {count !== undefined && <span className="studio-nav-count" aria-hidden="true">{formatCount(count)}</span>}
                </NavLink>
              );
            })}
          </div>
        </nav>
        <Link className="studio-back-app" to="/" aria-label="Back to Upwrite" title="Back to Upwrite">
          <ArrowLeft size={17} aria-hidden="true" /><span className="studio-nav-text">Back to Upwrite</span>
        </Link>
      </aside>
      {mobileOpen && (
        <button type="button" className="studio-nav-scrim" onClick={() => {
          setMobileOpen(false);
          mobileToggle.current?.focus();
        }} aria-label="Close Studio navigation" tabIndex={-1} />
      )}
      <header className="studio-header">
        <div className="studio-header-path">
          <button
            ref={mobileToggle}
            type="button"
            className="studio-icon-button studio-mobile-toggle"
            aria-expanded={mobileOpen}
            aria-controls="studio-navigation"
            aria-label={mobileOpen ? "Close Studio navigation" : "Open Studio navigation"}
            onClick={() => {
              if (account.current) account.current.open = false;
              setMobileOpen(!mobileOpen);
            }}
          >
            {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
          <Link to="/admin">Upwrite Studio</Link>
          <span className="studio-header-divider" aria-hidden="true">/</span>
          <span className="studio-header-section">{onTicketPage ? "Tickets" : folder?.label}</span>
        </div>
        <div className="studio-header-tools">
          <StudioIconButton
            icon={theme === "dark" ? Sun : Moon}
            label="Toggle color theme"
            onClick={() => dispatch(toggleTheme())}
          />
          <details className="studio-account" ref={account}>
            <summary aria-label="Administrator account" onClick={() => setMobileOpen(false)}>
              <Avatar name={user?.name} size="sm" />
              <span>{user?.name}</span>
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            <div className="studio-account-menu">
              <div className="studio-account-info"><strong>{user?.name}</strong><span>Administrator</span></div>
              <Link to="/settings/profile"><Settings size={16} aria-hidden="true" /> Settings</Link>
              <Link to="/"><ArrowLeft size={16} aria-hidden="true" /> Back to Upwrite</Link>
              <button type="button" disabled={signingOut.isLoading} onClick={() => void handleLogout()}>
                <LogOut size={16} aria-hidden="true" /> {signingOut.isLoading ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </details>
        </div>
      </header>
      <main className="studio-main" id="studio-main" tabIndex={-1}>
        <Outlet context={context} />
      </main>
      <SupportComposerModal open={composeOpen} onClose={() => setComposeOpen(false)} />
    </div>
  );
}
