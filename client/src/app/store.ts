import { configureStore, createListenerMiddleware } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { baseApi } from "../services/baseApi";
import { authReducer } from "../features/auth/authSlice";
import { uiReducer } from "../features/ui/uiSlice";
import { adminApi, canAccessStudio } from "../features/admin/adminApi";

const studioSessionListener = createListenerMiddleware();

export const store = configureStore({
  reducer: {
    auth: authReducer,
    ui: uiReducer,
    [baseApi.reducerPath]: baseApi.reducer,
    [adminApi.reducerPath]: adminApi.reducer
  },
  // Redux action history must not retain message contents or search terms after logout.
  devTools: false,
  middleware: (getDefaultMiddleware) => getDefaultMiddleware()
    .prepend(studioSessionListener.middleware)
    .concat(baseApi.middleware, adminApi.middleware)
});

studioSessionListener.startListening.withTypes<RootState, AppDispatch>()({
  predicate: (_action, { auth }, { auth: previous }) => canAccessStudio(previous) && (
    !canAccessStudio(auth) || auth.sessionEpoch !== previous.sessionEpoch || auth.user?._id !== previous.user?._id
  ),
  effect: (_action, { dispatch }) => {
    for (const request of [
      ...dispatch(adminApi.util.getRunningQueriesThunk()),
      ...dispatch(adminApi.util.getRunningMutationsThunk())
    ]) request.abort();
    dispatch(adminApi.util.resetApiState());
  }
});

setupListeners(store.dispatch);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
