import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radii, sharedStyles } from '../styles/theme';

/**
 * Broadcaster Setup modal for admin token auth, OBS Custom RTMP credentials, and live metadata editing.
 */
export function SetupModal({
  visible,
  stream,
  adminToken,
  adminObsInfo,
  onClose,
  onUnlockAdmin,
  onLockAdmin,
  onSaveMeta,
}) {
  const [tokenInput, setTokenInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [subtitleInput, setSubtitleInput] = useState('');
  const [metaError, setMetaError] = useState('');

  useEffect(() => {
    if (visible && stream) {
      setTitleInput(stream.title || '');
      setSubtitleInput(stream.subtitle || '');
    }
  }, [visible, stream]);

  const handleUnlock = async () => {
    setAuthError('');
    const res = await onUnlockAdmin(tokenInput, false);
    if (!res.ok) {
      setAuthError(res.error || 'Invalid admin token');
    }
  };

  const handleSaveMeta = async () => {
    if (!titleInput.trim()) {
      setMetaError('Title is required');
      return;
    }
    setMetaError('');
    const res = await onSaveMeta(titleInput, subtitleInput);
    if (!res.ok) {
      setMetaError(res.error || 'Failed to save stream info');
      return;
    }
    onClose();
  };

  const handleLock = () => {
    setTokenInput('');
    setAuthError('');
    onLockAdmin();
  };

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={sharedStyles.modalBackdrop} onPress={onClose}>
        <Pressable style={[sharedStyles.modalCard, styles.wideCard]} onPress={() => {}}>
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.header}>
              <Text style={styles.heading}>Broadcaster Setup (OBS Studio)</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close setup"
                onPress={onClose}
                style={({ pressed }) => [
                  sharedStyles.btn,
                  sharedStyles.btnGhost,
                  sharedStyles.btnSm,
                  pressed && sharedStyles.btnPressed,
                ]}
              >
                <Text style={[sharedStyles.btnText, sharedStyles.btnTextSm]}>✕</Text>
              </Pressable>
            </View>

            {!adminToken ? (
              <View style={styles.section}>
                <Text style={styles.fieldLabel}>
                  Admin Token (printed in terminal on server start)
                </Text>
                <View style={styles.inlineField}>
                  <TextInput
                    value={tokenInput}
                    onChangeText={setTokenInput}
                    secureTextEntry
                    placeholder="Paste ADMIN_TOKEN"
                    placeholderTextColor={colors.muted}
                    returnKeyType="go"
                    onSubmitEditing={() => void handleUnlock()}
                    style={[sharedStyles.input, styles.flexInput]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handleUnlock()}
                    style={({ pressed }) => [
                      sharedStyles.btn,
                      sharedStyles.btnPrimary,
                      pressed && sharedStyles.btnPressed,
                    ]}
                  >
                    <Text style={sharedStyles.btnText}>Unlock</Text>
                  </Pressable>
                </View>
                {authError ? <Text style={sharedStyles.errorText}>{authError}</Text> : null}
              </View>
            ) : (
              <>
                <View style={styles.section}>
                  <Text style={styles.sectionHeading}>OBS Custom RTMP Credentials</Text>
                  <View style={styles.copyList}>
                    {(adminObsInfo?.rtmpUrls || []).map((url) => (
                      <CopyRow key={url} label="OBS Server URL" value={url} buttonLabel="Copy URL" />
                    ))}
                    <CopyRow
                      label="Stream Key"
                      value={adminObsInfo?.streamKey || '—'}
                      buttonLabel="Copy Key"
                    />
                  </View>
                  <Text style={styles.note}>
                    {adminObsInfo
                      ? `ABR Mode: ${adminObsInfo.abrMode} (${adminObsInfo.videoEncoder}) · OBS Settings: H.264, Keyframe Interval 2 s, up to 3840×2160 (4K60).`
                      : 'Loading OBS configuration...'}
                  </Text>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionHeading}>Update Stream Info</Text>
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Title</Text>
                    <TextInput
                      value={titleInput}
                      onChangeText={setTitleInput}
                      maxLength={100}
                      placeholderTextColor={colors.muted}
                      style={sharedStyles.input}
                    />
                  </View>
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Subtitle</Text>
                    <TextInput
                      value={subtitleInput}
                      onChangeText={setSubtitleInput}
                      maxLength={200}
                      placeholderTextColor={colors.muted}
                      style={sharedStyles.input}
                    />
                  </View>

                  {metaError ? <Text style={sharedStyles.errorText}>{metaError}</Text> : null}

                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={handleLock}
                      style={({ pressed }) => [
                        sharedStyles.btn,
                        sharedStyles.btnGhost,
                        pressed && sharedStyles.btnPressed,
                      ]}
                    >
                      <Text style={sharedStyles.btnText}>Lock Admin</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleSaveMeta()}
                      style={({ pressed }) => [
                        sharedStyles.btn,
                        sharedStyles.btnPrimary,
                        pressed && sharedStyles.btnPressed,
                      ]}
                    >
                      <Text style={sharedStyles.btnText}>Save Stream Info</Text>
                    </Pressable>
                  </View>
                </View>
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function CopyRow({ label, value, buttonLabel }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures on non-HTTPS origins
    }
  };

  return (
    <View style={styles.copyRow}>
      <View style={styles.copyValueWrap}>
        <Text style={styles.copyLabel}>{label}</Text>
        <Text style={styles.copyCode} selectable>
          {value}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => void handleCopy()}
        style={({ pressed }) => [
          sharedStyles.btn,
          sharedStyles.btnSecondary,
          sharedStyles.btnSm,
          pressed && sharedStyles.btnPressed,
        ]}
      >
        <Text style={[sharedStyles.btnText, sharedStyles.btnTextSm]}>
          {copied ? 'Copied' : buttonLabel}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wideCard: {
    maxWidth: 580,
    maxHeight: '90%',
    padding: 0,
  },
  scrollContent: {
    padding: 20,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heading: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  section: {
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sectionHeading: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.muted,
    fontSize: 13,
  },
  inlineField: {
    flexDirection: 'row',
    gap: 8,
  },
  flexInput: {
    flex: 1,
    minWidth: 0,
  },
  copyList: {
    gap: 8,
  },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  copyValueWrap: {
    flex: 1,
    minWidth: 0,
  },
  copyLabel: {
    color: colors.muted,
    fontSize: 11,
    marginBottom: 2,
  },
  copyCode: {
    color: colors.accentSoftText,
    fontSize: 13,
    fontFamily: 'monospace',
  },
  note: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
});
