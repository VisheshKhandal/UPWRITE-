import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AppearanceSettings } from "../../types/models";

export type ThemeMode = "light" | "dark" | "system";
export type PreviewAppearancePatch = Partial<
  Pick<AppearanceSettings, "surfacePalette" | "accentColor" | "theme">
>;

export interface ToastMessage {
  id: string;
  title: string;
  tone?: "success" | "error" | "info";
  actionLabel?: string;
  actionId?: string;
}

interface UiState {
  theme: ThemeMode;
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  whatsNewOpen: boolean;
  previewAppearance: PreviewAppearancePatch | null;
  toasts: ToastMessage[];
}

const SIDEBAR_COLLAPSED_KEY = "upwrite-sidebar-collapsed";

const readStoredTheme = (): ThemeMode => {
  const stored = localStorage.getItem("upwrite-theme") as ThemeMode | null;
  return stored === "light" || stored === "dark" || stored === "system" ? stored : "dark";
};

const readStoredSidebarCollapsed = (): boolean => {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
};

const initialState: UiState = {
  theme: readStoredTheme(),
  sidebarOpen: false,
  sidebarCollapsed: readStoredSidebarCollapsed(),
  whatsNewOpen: false,
  previewAppearance: null,
  toasts: []
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    setTheme: (state, action: PayloadAction<ThemeMode>) => {
      state.theme = action.payload;
      localStorage.setItem("upwrite-theme", action.payload);
    },
    toggleTheme: (state) => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      localStorage.setItem("upwrite-theme", state.theme);
    },
    setSidebarOpen: (state, action: PayloadAction<boolean>) => {
      state.sidebarOpen = action.payload;
    },
    setSidebarCollapsed: (state, action: PayloadAction<boolean>) => {
      state.sidebarCollapsed = action.payload;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(action.payload));
      } catch {
        // Ignore storage restrictions.
      }
    },
    toggleSidebarCollapsed: (state) => {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(state.sidebarCollapsed));
      } catch {
        // Ignore storage restrictions.
      }
    },
    pushToast: (state, action: PayloadAction<Omit<ToastMessage, "id">>) => {
      state.toasts.push({ ...action.payload, id: crypto.randomUUID() });
    },
    removeToast: (state, action: PayloadAction<string>) => {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
    openWhatsNew: (state) => {
      state.whatsNewOpen = true;
    },
    closeWhatsNew: (state) => {
      state.whatsNewOpen = false;
    },
    setPreviewAppearance: (state, action: PayloadAction<PreviewAppearancePatch | null>) => {
      state.previewAppearance = action.payload;
    }
  }
});

export const {
  setTheme,
  toggleTheme,
  setSidebarOpen,
  setSidebarCollapsed,
  toggleSidebarCollapsed,
  pushToast,
  removeToast,
  openWhatsNew,
  closeWhatsNew,
  setPreviewAppearance
} = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
