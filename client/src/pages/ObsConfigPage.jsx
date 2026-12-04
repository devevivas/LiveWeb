import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeftIcon, CheckIcon, CopyIcon, LockIcon, SaveIcon } from '../components/Icons';
import { copyToClipboard } from '../platform/clipboard';
import { colors, radii, sharedStyles } from '../styles/theme';
import { formatBitrateKbps, formatHeightLabel } from '../utils/format';

/**
 * Dedicated OBS Studio configuration and broadcast management page (/obs, /setup).
 */
export default function ObsConfigPage({
  stream,
  adminToken,
  adminObsInfo,
  onNavigateViewer,
  onUnlockAdmin,
  onLockAdmin,
  onSaveMeta,
}) {
  const [tokenInput, setTokenInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const [titleInput, setTitleInput] = useState('');
  const [subtitleInput, setSubtitleInput] = useState('');
  const [metaError, setMetaError] = useState('');
  const [metaSaved, setMetaSaved] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);

  useEffect(() => {
    if (stream) {
      setTitleInput(stream.title || '');
      setSubtitleInput(stream.subtitle || '');
    }
  }, [stream]);

  const handleUnlock = async () => {
    if (unlocking) return;
    setAuthError('');
    setUnlocking(true);
    const res = await onUnlockAdmin(tokenInput, false);
    setUnlocking(false);
    if (!res.ok) {
      setAuthError(res.error || 'Invalid admin token');
      return;
    }
    setTokenInput('');
  };

  const handleSaveMeta = async () => {
    if (!titleInput.trim()) {
      setMetaError('Title is required');
      setMetaSaved(false);
      return;
    }
    setMetaError('');
    setMetaSaved(false);
    setSavingMeta(true);
    const res = await onSaveMeta(titleInput, subtitleInput);
    setSavingMeta(false);
    if (!res.ok) {
      setMetaError(res.error || 'Failed to save stream info');
      return;
    }
    setMetaSaved(true);
    setTimeout(() => setMetaSaved(false), 2500);
  };

  const handleLock = () => {
    setTokenInput('');
    setAuthError('');
    setMetaSaved(false);
    onLockAdmin();
  };

  const status = stream?.status || 'offline';
  const statusLabel = status === 'live' ? 'LIVE' : status === 'starting' ? 'CONNECTING' : 'OFFLINE';

  return (
    <View style={styles.pageShell}>
      <View style={styles.headerBar}>
        <View style={styles.headerLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to live stream"
            onPress={onNavigateViewer}
            style={({ hovered, pressed }) => [
              sharedStyles.btn,
              sharedStyles.btnGhost,
              sharedStyles.btnSm,
              hovered && sharedStyles.iconBtnHovered,
              pressed && sharedStyles.btnPressed,
            ]}
          >
            <ArrowLeftIcon size={15} color={colors.text} />
            <Text style={[sharedStyles.btnText, sharedStyles.btnTextSm]}>Watch Stream</Text>
          </Pressable>
          <View style={styles.headerTitleStack}>
            <Text accessibilityRole="header" style={styles.pageTitle}>
              OBS Studio Configuration
            </Text>
            <Text style={styles.pageSub}>
              Connect OBS Studio to LiveWeb and manage broadcast metadata
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <View style={styles.statusChip}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor:
                    status === 'live'
                      ? colors.live
                      : status === 'starting'
                        ? colors.warn
                        : colors.muted,
                },
              ]}
            />
            <Text style={styles.statusChipText}>{statusLabel}</Text>
          </View>
          {adminToken ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Lock admin"
              onPress={handleLock}
              style={({ hovered, pressed }) => [
                sharedStyles.btn,
                sharedStyles.btnSecondary,
                sharedStyles.btnSm,
                hovered && sharedStyles.iconBtnHovered,
                pressed && sharedStyles.btnPressed,
              ]}
            >
              <LockIcon size={14} color={colors.text} />
              <Text style={[sharedStyles.btnText, sharedStyles.btnTextSm]}>Lock</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.contentWrap}>
        {!adminToken ? (
          <View style={[styles.card, styles.authCard]}>
            <Text style={styles.cardTitle}>Broadcaster Authentication</Text>
            <Text style={styles.note}>
              Enter the Admin Token printed in your server terminal when starting LiveWeb to unlock
              OBS RTMP credentials and live stream settings.
            </Text>

            <View style={styles.inlineField}>
              <TextInput
                value={tokenInput}
                onChangeText={setTokenInput}
                secureTextEntry
                autoFocus
                placeholder="Paste ADMIN_TOKEN"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Admin token"
                returnKeyType="go"
                onSubmitEditing={() => void handleUnlock()}
                style={[sharedStyles.input, styles.flexInput]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Unlock admin configuration"
                disabled={unlocking}
                onPress={() => void handleUnlock()}
                style={({ pressed }) => [
                  sharedStyles.btn,
                  sharedStyles.btnPrimary,
                  pressed && sharedStyles.btnPressed,
                ]}
              >
                <LockIcon size={14} color={colors.text} unlocked />
                <Text style={sharedStyles.btnText}>
                  {unlocking ? 'Unlocking...' : 'Unlock'}
                </Text>
              </Pressable>
            </View>
            {authError ? <Text style={sharedStyles.errorText}>{authError}</Text> : null}
          </View>
        ) : (
          <View style={styles.grid}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>1. OBS Custom RTMP Credentials</Text>
              <Text style={styles.note}>
                In OBS Studio, open Settings → Stream, choose Custom…, and paste one of the Server
                URLs below along with your Stream Key.
              </Text>

              <View style={styles.copyList}>
                {(adminObsInfo?.rtmpUrls || []).map((url) => (
                  <CopyRow key={url} label="OBS Server URL" value={url} />
                ))}
                <CopyRow label="Stream Key" value={adminObsInfo?.streamKey || '—'} />
              </View>

              <View style={styles.guideBox}>
                <Text style={styles.guideTitle}>Recommended OBS Output & Video Settings</Text>
                <Text style={styles.guideLine}>
                  {`• Server Mode: ${adminObsInfo?.abrMode || 'auto'} (${adminObsInfo?.videoEncoder || 'auto'})`}
                </Text>
                <Text style={styles.guideLine}>• Video Encoder: Hardware H.264 (Apple VT / NVENC / x264)</Text>
                <Text style={styles.guideLine}>• Keyframe Interval: 2 s (ensures clean adaptive switching)</Text>
                <Text style={styles.guideLine}>• Resolution: 720p, 1080p, 1440p, or 4K (2160p)</Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>2. Stream Info & Ingest Status</Text>

              <View style={styles.statsGrid}>
                <InfoMetric label="Ingest Status" value={statusLabel} />
                <InfoMetric
                  label="Source Resolution"
                  value={
                    stream?.sourceHeight ? `${stream.sourceWidth}×${stream.sourceHeight}` : 'Waiting'
                  }
                />
                <InfoMetric
                  label="ABR Tiers"
                  value={
                    stream?.variants?.length
                      ? stream.variants.map((v) => formatHeightLabel(v.height)).join(', ')
                      : '—'
                  }
                />
                <InfoMetric
                  label="Bitrate / FPS"
                  value={
                    stream?.bitrateKbps || stream?.fps
                      ? `${formatBitrateKbps(stream?.bitrateKbps)} · ${stream?.fps || '—'} fps`
                      : '—'
                  }
                />
                <InfoMetric label="Active Viewers" value={String(stream?.viewerCount ?? 0)} />
                <InfoMetric
                  label="Viewer Passcode"
                  value={adminObsInfo?.passcodeEnabled ? 'Enabled' : 'Disabled'}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Stream Title</Text>
                <TextInput
                  value={titleInput}
                  onChangeText={(next) => {
                    setTitleInput(next);
                    setMetaSaved(false);
                  }}
                  maxLength={100}
                  placeholder="Live OBS Broadcast"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Stream title"
                  style={sharedStyles.input}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Stream Subtitle</Text>
                <TextInput
                  value={subtitleInput}
                  onChangeText={(next) => {
                    setSubtitleInput(next);
                    setMetaSaved(false);
                  }}
                  maxLength={200}
                  placeholder="Streaming directly from OBS Studio"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Stream subtitle"
                  style={sharedStyles.input}
                />
              </View>

              {metaError ? <Text style={sharedStyles.errorText}>{metaError}</Text> : null}
              {metaSaved ? (
                <Text style={styles.savedText}>Stream info saved and synced to viewers.</Text>
              ) : null}

              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save stream info"
                  disabled={savingMeta}
                  onPress={() => void handleSaveMeta()}
                  style={({ pressed }) => [
                    sharedStyles.btn,
                    sharedStyles.btnPrimary,
                    pressed && sharedStyles.btnPressed,
                  ]}
                >
                  <SaveIcon size={14} color={colors.text} />
                  <Text style={sharedStyles.btnText}>
                    {savingMeta ? 'Saving...' : 'Save Stream Info'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(value);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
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
        accessibilityLabel={`Copy ${label}`}
        onPress={() => void handleCopy()}
        style={({ hovered, pressed }) => [
          sharedStyles.iconBtn,
          hovered && sharedStyles.iconBtnHovered,
          pressed && sharedStyles.btnPressed,
        ]}
      >
        {copied ? (
          <CheckIcon size={16} color={colors.accentSoftText} />
        ) : (
          <CopyIcon size={15} color={colors.text} />
        )}
      </Pressable>
    </View>
  );
}

function InfoMetric({ label, value }) {
  return (
    <View style={styles.metricCell}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pageShell: {
    flex: 1,
    minHeight: '100%',
    backgroundColor: colors.bg,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    flexShrink: 1,
  },
  headerTitleStack: {
    gap: 2,
  },
  pageTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
  },
  pageSub: {
    color: colors.muted,
    fontSize: 12,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusChipText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  contentWrap: {
    padding: 20,
    width: '100%',
    maxWidth: 1080,
    alignSelf: 'center',
    gap: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    alignItems: 'flex-start',
  },
  card: {
    flex: 1,
    minWidth: 300,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 20,
    gap: 14,
  },
  authCard: {
    maxWidth: 500,
    width: '100%',
    alignSelf: 'center',
    marginTop: 24,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  note: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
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
  guideBox: {
    padding: 12,
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  guideTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
  },
  guideLine: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricCell: {
    flexGrow: 1,
    minWidth: 140,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  metricLabel: {
    color: colors.muted,
    fontSize: 11,
  },
  metricValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.muted,
    fontSize: 12,
  },
  savedText: {
    color: colors.accentSoftText,
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
});
