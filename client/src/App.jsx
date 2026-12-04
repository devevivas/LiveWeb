import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLiveStream } from './hooks/useLiveStream';
import { ViewerPage } from './pages/ViewerPage';
import { getCurrentPath, navigateToPath, setPageTitle, subscribeToPath } from './platform/browser';
import { colors } from './styles/theme';

const ObsConfigPage = lazy(() => import('./pages/ObsConfigPage'));

function isObsRoute(routePath) {
  return routePath === '/obs' || routePath === '/setup';
}

/**
 * Root React Native application shell routing between the Viewer page (/) and OBS Configuration page (/obs).
 */
export default function App() {
  const [routePath, setRoutePath] = useState(getCurrentPath);

  useEffect(() => subscribeToPath(setRoutePath), []);

  const {
    stream,
    chat,
    passcodeRequired,
    adminToken,
    adminObsInfo,
    submitPasscode,
    sendChatMessage,
    deleteChatMessage,
    clearChat,
    unlockAdmin,
    lockAdmin,
    updateStreamMeta,
  } = useLiveStream();

  const navigateViewer = useCallback(() => {
    navigateToPath('/');
  }, []);

  useEffect(() => {
    if (isObsRoute(routePath)) {
      setPageTitle('OBS Studio Configuration — LiveWeb');
      return;
    }
    setPageTitle(`${stream?.title || 'Live OBS Broadcast'} — LiveWeb`);
  }, [routePath, stream?.title]);

  if (isObsRoute(routePath)) {
    return (
      <Suspense
        fallback={
          <View style={styles.loadingShell}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        }
      >
        <ObsConfigPage
          stream={stream}
          adminToken={adminToken}
          adminObsInfo={adminObsInfo}
          onNavigateViewer={navigateViewer}
          onUnlockAdmin={unlockAdmin}
          onLockAdmin={lockAdmin}
          onSaveMeta={updateStreamMeta}
        />
      </Suspense>
    );
  }

  return (
    <ViewerPage
      stream={stream}
      chat={chat}
      passcodeRequired={passcodeRequired}
      adminToken={adminToken}
      onSubmitPasscode={submitPasscode}
      onSendChatMessage={sendChatMessage}
      onDeleteChatMessage={deleteChatMessage}
      onClearChat={clearChat}
    />
  );
}

const styles = StyleSheet.create({
  loadingShell: {
    flex: 1,
    minHeight: '100%',
    backgroundColor: colors.bg,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
