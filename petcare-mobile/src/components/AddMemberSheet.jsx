import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, QrCode, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { errorMessage, fieldErrors, householdApi } from '../services/api';
import { colors } from '../theme';
import { notify } from '../utils/dialog';
import BottomSheet from './BottomSheet';
import QrCodeSvg from './QrCodeSvg';
import { Chip, Field, PrimaryButton, T } from './ui';

const ROLES = [
  ['caregiver', 'Caregiver'],
  ['helper', 'Pet helper'],
];

function MemberForm({ onClose }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState('qr'); // 'qr' | 'email'
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('caregiver');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const qrQuery = useQuery({
    queryKey: ['household-invite', role],
    enabled: mode === 'qr',
    staleTime: 60000,
    queryFn: () => householdApi.createInvite({ role }),
  });

  const invite = qrQuery.data;
  const qrLoading = qrQuery.isLoading || qrQuery.isFetching;

  const saveEmail = async () => {
    setBusy(true);
    setError(null);
    try {
      await householdApi.addMember({ email: email.trim(), role });
      await qc.invalidateQueries();
      onClose();
      notify('Invite sent', `We emailed ${email.trim()} an invite code. They join once they enter it in the app — they'll stay pending until then.`, 'success');
    } catch (e) {
      setError(fieldErrors(e).email?.[0] ?? errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible onClose={onClose} title="Invite a household member">
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        <Chip
          label="QR Invite"
          icon={<QrCode size={14} color={mode === 'qr' ? colors.onAccent : colors.ink} />}
          on={mode === 'qr'}
          onPress={() => {
            setError(null);
            setMode('qr');
          }}
        />
        <Chip
          label="By Email"
          icon={<Mail size={14} color={mode === 'email' ? colors.onAccent : colors.ink} />}
          on={mode === 'email'}
          onPress={() => {
            setError(null);
            setMode('email');
          }}
        />
      </View>

      <T w="bold" size={12} color={colors.mute} style={{ marginBottom: 6 }}>
        SELECT MEMBER ROLE
      </T>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        {ROLES.map(([key, label]) => (
          <Chip key={key} label={label} on={role === key} onPress={() => setRole(key)} color={colors.sageDark} />
        ))}
      </View>

      {mode === 'qr' ? (
        <View style={{ gap: 12 }}>
          <View
            style={{
              backgroundColor: colors.warm,
              borderRadius: 24,
              padding: 18,
              alignItems: 'center',
              borderWidth: 1.5,
              borderColor: colors.orange,
              gap: 10,
            }}>
            <T w="black" size={16} color={colors.ink}>
              {invite?.household?.emoji ?? '🏡'} {invite?.household?.name ?? 'Household Invite'}
            </T>
            {qrLoading ? (
              <View style={{ width: 172, height: 172, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator size="large" color={colors.orange} />
              </View>
            ) : invite ? (
              <>
                <View style={{ padding: 10, backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.border }}>
                  <QrCodeSvg value={invite.qr_payload} size={164} />
                </View>
                <View style={{ backgroundColor: colors.white, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.border, alignItems: 'center' }}>
                  <T w="bold" size={10} color={colors.mute} style={{ letterSpacing: 0.6 }}>
                    INVITE CODE
                  </T>
                  <T selectable w="black" size={22} color={colors.orangeDark} style={{ letterSpacing: 1.5 }}>
                    {invite.code}
                  </T>
                </View>
              </>
            ) : null}
            <T w="regular" size={12} color={colors.mute} style={{ textAlign: 'center', lineHeight: 17 }}>
              Have the member open Profile → Switch / Join and scan this QR card (or enter the code). They will get a confirmation prompt before syncing.
            </T>
          </View>

          {qrQuery.isError ? (
            <T w="bold" size={13} color={colors.red}>
              {errorMessage(qrQuery.error)}
            </T>
          ) : null}

          <PrimaryButton
            title="Refresh QR code"
            icon={<RefreshCw size={16} color={colors.ink} />}
            color={colors.cream}
            textColor={colors.ink}
            loading={qrLoading}
            onPress={() => qrQuery.refetch()}
          />
        </View>
      ) : (
        <View>
          <T w="regular" size={14} color={colors.mute} style={{ marginBottom: 12 }}>
            Enter their email and we send them an invite code. They join once they enter it under Profile → Switch / Join — nothing syncs until they accept.
          </T>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="friend@gmail.com"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            maxLength={255}
            error={error}
          />
          <PrimaryButton title="Send invite" loading={busy} disabled={!email.trim()} onPress={saveEmail} />
        </View>
      )}
    </BottomSheet>
  );
}

export default function AddMemberSheet({ visible, ...props }) {
  return visible ? <MemberForm {...props} /> : null;
}
