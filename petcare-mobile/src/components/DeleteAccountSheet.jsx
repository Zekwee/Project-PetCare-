import { TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { authApi, errorMessage, fieldErrors } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';
import BottomSheet from './BottomSheet';
import { Field, IconBox, PrimaryButton, T } from './ui';

export default function DeleteAccountSheet({ visible, onClose }) {
  const { user, logout } = useAuth();
  const hasPassword = !!user?.has_password;
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await authApi.deleteAccount(hasPassword ? { password: value } : { confirmation: value.trim() });
      onClose?.();
      logout();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(fe.password?.[0] ?? fe.confirmation?.[0] ?? errorMessage(e));
      setBusy(false);
    }
  };

  const canSubmit = hasPassword ? value.length > 0 : value.trim() === 'DELETE';

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Delete account">
      <View style={{ gap: 14, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: colors.redSoft, borderRadius: 20, padding: 14 }}>
          <IconBox bg={colors.redPale} size={40}>
            <TriangleAlert size={20} color={colors.red} />
          </IconBox>
          <T w="regular" size={14} color={colors.ink} style={{ flex: 1, lineHeight: 20 }}>
            This permanently deletes your account, your personal data, and any household where you are the only member. Shared households keep their pets, tasks, and records.
          </T>
        </View>

        {hasPassword ? (
          <Field label="Enter your password to confirm" value={value} onChangeText={setValue} placeholder="Your current password" secureTextEntry autoComplete="current-password" error={error} />
        ) : (
          <Field label="Type DELETE to confirm" value={value} onChangeText={setValue} placeholder="DELETE" autoCapitalize="characters" error={error} />
        )}

        <PrimaryButton title="Permanently delete account" color={colors.red} loading={busy} disabled={!canSubmit} onPress={confirm} />
      </View>
    </BottomSheet>
  );
}
