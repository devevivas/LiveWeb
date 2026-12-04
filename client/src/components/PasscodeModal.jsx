import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, sharedStyles } from '../styles/theme';

/**
 * Shared viewer passcode modal rendered when VIEWER_PASSCODE is active on the server.
 */
export function PasscodeModal({ visible, onSubmitPasscode }) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!passcode || submitting) return;
    setSubmitting(true);
    setError('');
    const res = await onSubmitPasscode(passcode);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Incorrect passcode');
      return;
    }
    setPasscode('');
  };

  return (
    <Modal transparent visible={visible} animationType="fade">
      <View style={sharedStyles.modalBackdrop}>
        <View style={sharedStyles.modalCard}>
          <Text style={styles.heading}>Enter Stream Passcode</Text>
          <Text style={styles.sub}>This broadcast is protected by a shared viewer passcode.</Text>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Passcode</Text>
            <TextInput
              value={passcode}
              onChangeText={setPasscode}
              secureTextEntry
              autoFocus
              placeholder="Enter passcode"
              placeholderTextColor={colors.muted}
              returnKeyType="go"
              onSubmitEditing={() => void handleSubmit()}
              style={sharedStyles.input}
            />
          </View>

          {error ? <Text style={sharedStyles.errorText}>{error}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={() => void handleSubmit()}
              style={({ pressed }) => [
                sharedStyles.btn,
                sharedStyles.btnPrimary,
                pressed && sharedStyles.btnPressed,
              ]}
            >
              <Text style={sharedStyles.btnText}>
                {submitting ? 'Unlocking...' : 'Unlock Stream'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  heading: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  sub: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.muted,
    fontSize: 13,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
});
