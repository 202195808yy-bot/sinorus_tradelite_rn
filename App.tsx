import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { setOnSessionExpired } from './src/services/apiClient';
import { store, useAppDispatch } from './src/store';
import { hydrateSessionThunk, logout, pingServerThunk } from './src/store/slices/authSlice';
import { hydrateSyncQueueThunk } from './src/store/slices/syncSlice';
import { hydrateTodosThunk, refreshLiveDataThunk } from './src/store/slices/tradeSlice';
import { FeedbackHost } from './src/components/FeedbackHost';
import { RootNavigator } from './src/navigation/RootNavigator';

function Bootstrapper() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    setOnSessionExpired(() => {
      dispatch(logout());
    });
    (async () => {
      try {
        const res = await dispatch(hydrateSessionThunk()).unwrap();
        await Promise.all([dispatch(hydrateSyncQueueThunk()), dispatch(hydrateTodosThunk())]);
        if (res.hasToken) {
          dispatch(pingServerThunk());
          dispatch(refreshLiveDataThunk());
        }
      } catch {
        // Ignore hydration errors on cold start
      }
    })();
    return () => setOnSessionExpired(null);
  }, [dispatch]);

  return (
    <>
      <StatusBar barStyle="dark-content" />
      <RootNavigator />
      <FeedbackHost />
    </>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <Bootstrapper />
      </SafeAreaProvider>
    </Provider>
  );
}
