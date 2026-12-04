import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { readStorage, writeStorage } from '../platform/storage';
import { colors, radii, sharedStyles } from '../styles/theme';
import { ArrowDownIcon, CloseIcon, SendIcon, TrashIcon } from './Icons';

const AUTHOR_KEY = 'liveweb.author';

const ChatRow = memo(function ChatRow({ msg, canModerate, onDeleteMessage }) {
  return (
    <View style={styles.chatItem}>
      {msg.kind === 'user' ? (
        <Text style={styles.chatText}>
          <Text style={styles.chatAuthor}>{`${msg.author} `}</Text>
          <Text>{msg.text}</Text>
        </Text>
      ) : (
        <Text style={styles.chatSystem}>{msg.text}</Text>
      )}

      {canModerate && msg.kind === 'user' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete message"
          onPress={() => void onDeleteMessage(msg.id)}
          style={({ hovered, pressed }) => [
            styles.deleteBtn,
            hovered && sharedStyles.iconBtnHovered,
            pressed && sharedStyles.btnPressed,
          ]}
        >
          <CloseIcon size={13} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
});

/**
 * Minimalist live chat panel with SVG icon controls, auto-stick scrolling, and admin moderation.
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
  const [author, setAuthor] = useState(() => readStorage(AUTHOR_KEY, 'local'));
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
    writeStorage(AUTHOR_KEY, trimmedAuthor, 'local');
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
            accessibilityLabel="Clear chat"
            onPress={() => void onClearChat()}
            style={({ hovered, pressed }) => [
              sharedStyles.iconBtn,
              hovered && sharedStyles.iconBtnHovered,
              pressed && sharedStyles.btnPressed,
            ]}
          >
            <TrashIcon size={15} color={colors.muted} />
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
            <ChatRow
              key={msg.id}
              msg={msg}
              canModerate={Boolean(adminToken)}
              onDeleteMessage={onDeleteMessage}
            />
          ))}
        </ScrollView>

        {unreadBelow ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to latest messages"
            onPress={scrollToBottom}
            style={({ pressed }) => [styles.unreadPill, pressed && sharedStyles.btnPressed]}
          >
            <ArrowDownIcon size={13} color={colors.text} />
            <Text style={styles.unreadPillText}>New messages</Text>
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
            accessibilityLabel="Send message"
            onPress={() => void handleSubmit()}
            style={({ pressed }) => [
              styles.sendBtn,
              pressed && sharedStyles.btnPressed,
            ]}
          >
            <SendIcon size={16} color={colors.text} />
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
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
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
    fontSize: 13,
    lineHeight: 19,
  },
  chatAuthor: {
    fontWeight: '600',
    color: colors.author,
  },
  chatSystem: {
    flex: 1,
    color: colors.muted,
    fontStyle: 'italic',
    fontSize: 12,
  },
  deleteBtn: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadPill: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
    alignItems: 'center',
  },
  messageInput: {
    flex: 1,
    minWidth: 0,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
