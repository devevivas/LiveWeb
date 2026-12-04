import { useCallback, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { ChatPanel } from '../components/ChatPanel';
import { PasscodeModal } from '../components/PasscodeModal';
import { TopBar } from '../components/TopBar';
import { VideoStage } from '../components/VideoStage';
import { colors } from '../styles/theme';

/**
 * Primary live stream viewer page focused on watching the broadcast and real-time chat.
 */
export function ViewerPage({
  stream,
  chat,
  passcodeRequired,
  adminToken,
  onSubmitPasscode,
  onSendChatMessage,
  onDeleteChatMessage,
  onClearChat,
}) {
  const { width, height } = useWindowDimensions();
  const [theater, setTheater] = useState(false);

  const toggleTheater = useCallback(() => {
    setTheater((prev) => !prev);
  }, []);

  const isDesktopSplit = width >= 960 && !theater;
  const desktopChatHeight = Math.max(420, height - 96);

  return (
    <View style={styles.pageShell}>
      <TopBar stream={stream} />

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
            onSendMessage={onSendChatMessage}
            onDeleteMessage={onDeleteChatMessage}
            onClearChat={onClearChat}
          />
        </View>
      </View>

      <PasscodeModal visible={passcodeRequired} onSubmitPasscode={onSubmitPasscode} />
    </View>
  );
}

const styles = StyleSheet.create({
  pageShell: {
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
