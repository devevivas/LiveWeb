import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radii, sharedStyles } from '../styles/theme';

const AUTHOR_KEY = 'liveweb.author';

function readStoredAuthor() {
  try {
    return window.localStorage.getItem(AUTHOR_KEY) || '';
  } catch {
    return '';
  }
}

function writeStoredAuthor(author) {
  try {
    window.localStorage.setItem(AUTHOR_KEY, author);
  } catch {
    // Ignore restricted storage
  }
}

/**
 * Live chat panel with auto-stick scrolling, unread pill, rate-limit feedback, and admin moderation.
 */
export function ChatPanel({
  chat,
  adminToken,
  compactHeight = false,
  panelHeight,
  onSendMessage,
  onDeleteMessage,
  onClearChat,
}) {
  const [author, setAuthor] = useState(readStoredAuthor);
  const [messageText, setMessageText] = useState('');
  const [error, setError] = useState('');
  const [unreadBelow, setUnreadBelow] = useState(false);

  const scrollRef = useRef(null);
  const stickToBottomRef = useRef(true);

  const scrollToBottom = () => {
    stickToBottomRef.current = true;
    setUnreadBelow(false);
    scrollRef.current?.scrollToEnd({ animated: false });
  };

  useEffect(() => {
    if (stickToBottomRef.current) {
      scrollRef.current?.scrollToEnd({ animated: false });
    } else if (chat.length > 0) {
      setUnreadBelow(true);
    }
  }, [chat]);

  const handleScroll = (ev) => {
    const { contentOffset, contentSize, layoutMeasurement } = ev.nativeEvent;
    const distanceFromBottom = contentSize.height - contentOffset.y - layoutMeasurement.height;
    const nearBottom = distanceFromBottom < 36;
    stickToBottomRef.current = nearBottom;
    if (nearBottom) {
      setUnreadBelow(false);
    }
  };

  const handleSubmit = async () => {
    const trimmedAuthor = author.trim();
    const trimmedText = messageText.trim();
    if (!trimmedAuthor || !trimmedText) {
      setError('Enter both your display name and a message.');
      return;
    }
    setError('');
    writeStoredAuthor(trimmedAuthor);
    const res = await onSendMessage(trimmedAuthor, trimmedText);
    if (!res.ok) {
      setError(res.error || 'Could not send message');
      return;
    }
    setMessageText('');
  };

  return (
    <View
      style={[
        styles.panel,
        compactHeight ? styles.panelCompact : panelHeight ? { height: panelHeight } : styles.panelCompact,
      ]}
    >
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Live Chat</Text>
        {adminToken ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void onClearChat()}
            style={({ pressed }) => [
              sharedStyles.btn,
              sharedStyles.btnGhost,
              sharedStyles.btnXs,
              pressed && sharedStyles.btnPressed,
            ]}
          >
            <Text style={[sharedStyles.btnText, sharedStyles.btnTextXs]}>Clear</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.feedWrap}>
        <ScrollView
          ref={scrollRef}
          style={styles.feed}
          contentContainerStyle={styles.feedContent}
          onScroll={handleScroll}
          scrollEventThrottle={64}
          onContentSizeChange={() => {
            if (stickToBottomRef.current) {
              scrollRef.current?.scrollToEnd({ animated: false });
            }
          }}
        >
          {chat.map((msg) => (
            <View key={msg.id} style={styles.chatItem}>
              {msg.kind === 'user' ? (
                <Text style={styles.chatText}>
                  <Text style={styles.chatAuthor}>{`${msg.author} `}</Text>
                  <Text>{msg.text}</Text>
                </Text>
              ) : (
                <Text style={styles.chatSystem}>{msg.text}</Text>
              )}

              {adminToken && msg.kind === 'user' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Delete message"
                  onPress={() => void onDeleteMessage(msg.id)}
                  style={styles.deleteBtn}
                >
                  <Text style={styles.deleteBtnText}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </ScrollView>

        {unreadBelow ? (
          <Pressable
            accessibilityRole="button"
            onPress={scrollToBottom}
            style={({ pressed }) => [styles.unreadPill, pressed && sharedStyles.btnPressed]}
          >
            <Text style={styles.unreadPillText}>New messages below ↓</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.form}>
        <TextInput
          value={author}
          onChangeText={setAuthor}
          maxLength={24}
          placeholder="Your name"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Display name"
          style={sharedStyles.input}
        />

        <View style={styles.messageRow}>
          <TextInput
            value={messageText}
            onChangeText={setMessageText}
            maxLength={300}
            placeholder="Send a message..."
            placeholderTextColor={colors.muted}
            accessibilityLabel="Chat message"
            returnKeyType="send"
            onSubmitEditing={() => void handleSubmit()}
            style={[sharedStyles.input, styles.messageInput]}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleSubmit()}
            style={({ pressed }) => [
              sharedStyles.btn,
              sharedStyles.btnPrimary,
              pressed && sharedStyles.btnPressed,
            ]}
          >
            <Text style={sharedStyles.btnText}>Send</Text>
          </Pressable>
        </View>

        {error ? <Text style={sharedStyles.errorText}>{error}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexDirection: 'column',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    overflow: 'hidden',
    minHeight: 360,
  },
  panelCompact: {
    height: 380,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  feedWrap: {
    flex: 1,
    position: 'relative',
    minHeight: 0,
  },
  feed: {
    flex: 1,
  },
  feedContent: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  chatText: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    lineHeight: 19,
  },
  chatAuthor: {
    fontWeight: '700',
    color: colors.author,
  },
  chatSystem: {
    flex: 1,
    color: colors.muted,
    fontStyle: 'italic',
    fontSize: 13,
  },
  deleteBtn: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  deleteBtnText: {
    color: colors.muted,
    fontSize: 12,
  },
  unreadPill: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  unreadPillText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  form: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  messageRow: {
    flexDirection: 'row',
    gap: 8,
  },
  messageInput: {
    flex: 1,
    minWidth: 0,
  },
});
