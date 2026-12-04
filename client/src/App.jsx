import { useCallback, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { ChatPanel } from './components/ChatPanel';
import { PasscodeModal } from './components/PasscodeModal';
import { SetupModal } from './components/SetupModal';
import { TopBar } from './components/TopBar';
import { VideoStage } from './components/VideoStage';
import { useLiveStream } from './hooks/useLiveStream';
import { colors } from './styles/theme';

/**
 * Root React Native Web application shell for LiveWeb OBS streaming & live chat.
 */
export default function App() {
  const { width, height } = useWindowDimensions();
  const [theater, setTheater] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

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

  const toggleTheater = useCallback(() => {
    setTheater((prev) => !prev);
  }, []);

  const isDesktopSplit = width >= 960 && !theater;
  const desktopChatHeight = Math.max(420, height - 96);

  return (
    <View style={styles.appShell}>
      <TopBar stream={stream} onOpenSetup={() => setSetupOpen(true)} />

      <View
        style={[
          styles.workspace,
          isDesktopSplit ? styles.workspaceRow : styles.workspaceStacked,
        ]}
      >
        <View style={styles.stageWrap}>
          <VideoStage stream={stream} theater={theater} onToggleTheater={toggleTheater} />
        </View>

        <View style={isDesktopSplit ? styles.chatDesktopWrap : styles.chatStackedWrap}>
          <ChatPanel
            chat={chat}
            adminToken={adminToken}
            compactHeight={!isDesktopSplit}
            panelHeight={isDesktopSplit ? desktopChatHeight : undefined}
            onSendMessage={sendChatMessage}
            onDeleteMessage={deleteChatMessage}
            onClearChat={clearChat}
          />
        </View>
      </View>

      <PasscodeModal visible={passcodeRequired} onSubmitPasscode={submitPasscode} />

      <SetupModal
        visible={setupOpen}
        stream={stream}
        adminToken={adminToken}
        adminObsInfo={adminObsInfo}
        onClose={() => setSetupOpen(false)}
        onUnlockAdmin={unlockAdmin}
        onLockAdmin={lockAdmin}
        onSaveMeta={updateStreamMeta}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  appShell: {
    flex: 1,
    minHeight: '100%',
    backgroundColor: colors.bg,
  },
  workspace: {
    flex: 1,
    gap: 16,
    padding: 16,
  },
  workspaceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  workspaceStacked: {
    flexDirection: 'column',
  },
  stageWrap: {
    flex: 1,
    minWidth: 0,
    width: '100%',
  },
  chatDesktopWrap: {
    width: 360,
    flexShrink: 0,
  },
  chatStackedWrap: {
    width: '100%',
  },
});
