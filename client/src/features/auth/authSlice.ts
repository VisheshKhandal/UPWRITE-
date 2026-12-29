import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { User } from "../../types/models";

interface AuthState {
  accessToken: string | null;
  user: User | null;
  initialized: boolean;
  sessionEpoch: number;
  studioDenied: boolean;
}

const initialState: AuthState = {
  accessToken: null,
  user: null,
  initialized: false,
  sessionEpoch: 0,
  studioDenied: false
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials: (state, action: PayloadAction<{ accessToken: string; user?: User | null }>) => {
      state.accessToken = action.payload.accessToken;
      if (action.payload.user !== undefined) {
        state.sessionEpoch += 1;
        state.studioDenied = false;
        state.user = action.payload.user;
      }
    },
    setCurrentUser: (state, action: PayloadAction<User | null>) => {
      state.user = action.payload;
    },
    setInitialized: (state, action: PayloadAction<boolean>) => {
      state.initialized = action.payload;
    },
    denyStudio: (state) => {
      state.studioDenied = true;
    },
    logout: (state) => {
      state.sessionEpoch += 1;
      state.studioDenied = false;
      state.accessToken = null;
      state.user = null;
      state.initialized = true;
    }
  }
});

export const { setCredentials, setCurrentUser, setInitialized, denyStudio, logout } = authSlice.actions;
export const authReducer = authSlice.reducer;
