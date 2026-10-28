import { Check, CheckCircle2, QrCode, Users } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { useAuth } from '../context/AuthContext';
import { useHouseholds } from '../hooks/useApi';
import { errorMessage, filePart, householdApi } from '../services/api';
import { colors } from '../theme';
import { notify } from '../utils/dialog';
import { chooseImageSource, pickImage } from '../utils/pickImage';
import BottomSheet from './BottomSheet';
import { Card, ErrorState, Field, PressableScale, PrimaryButton, T } from './ui';

const ROLE_LABEL = { owner: 'Owner', caregiver: 'Caregiver', helper: 'Pet helper' };

export default function HouseholdSheet({ visible, onClose }) {
  const { household, switchHousehold, createHousehold, syncHousehold } = useAuth();
  const query = useHouseholds();
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    if (!inviteCode.trim()) return;
    setScanBusy(true);
    setError(null);
    try {
      const res = await householdApi.previewInvite({ code: inviteCode.trim() });
      setPreview(res);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setScanBusy(false);
    }
  };

  const scanQrInvite = () =>
    chooseImageSource(async (source) => {
      const picked = await pickImage(source, { allowsEditing: false, quality: 0.6 });
      if (!picked) return;
      setScanBusy(true);
      setError(null);
      try {
        const body = new FormData();
        body.append('file', await filePart(picked, 'invite_qr.jpg'));
        const res = await householdApi.previewInvite(body);
        setPreview(res);
      } catch (e) {
        setError(errorMessage(e, "Couldn't read the QR invite. Make sure the invite card is clear or type the 6-character code below."));
      } finally {
        setScanBusy(false);
      }
    }, 'Scan QR Invite');

  const confirmJoin = async () => {
    if (!preview?.code) return;
    setBusy(true);
    setError(null);
    try {
      const res = await householdApi.acceptInvite({ code: preview.code });
      syncHousehold(res.household);
      setPreview(null);
      setInviteCode('');
      onClose();
      notify(
        `Joined ${res.household?.name ?? 'household'}!`,
        res.message ?? 'Your account is now synced with this household.',
        'success',
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={() => {
        setPreview(null);
        setError(null);
        onClose();
      }}
      title={preview ? 'Confirm household invite' : 'Switch or join household'}>
      {preview ? (
        <View style={{ gap: 14 }}>
          <View
            style={{
              backgroundColor: colors.warm,
              borderRadius: 22,
              padding: 18,
              borderWidth: 1.5,
              borderColor: colors.orange,
              gap: 10,
              alignItems: 'center',
            }}>
            <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
              <T size={34}>{preview.household?.emoji ?? '🏡'}</T>
            </View>
            <T w="black" size={20} color={colors.ink}>
              {preview.household?.name}
            </T>
            <T w="bold" size={13} color={colors.mute}>
              Invited by {preview.inviter_name} · Role: {ROLE_LABEL[preview.role] ?? preview.role}
            </T>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
              <View style={{ backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Users size={13} color={colors.orangeDark} />
                <T w="extra" size={12} color={colors.ink}>
                  {preview.household?.members_count ?? 1} members · {preview.household?.pets_count ?? 0} pets
                </T>
              </View>
            </View>
            <T w="regular" size={13} color={colors.mute} style={{ textAlign: 'center', marginTop: 4 }}>
              Joining will sync all pets, care schedules, and medical records from {preview.household?.name} to your account.
            </T>
          </View>

          {error ? (
            <T w="bold" size={13} color={colors.red}>
              {error}
            </T>
          ) : null}

          <PrimaryButton
            title={`Confirm & Join ${preview.household?.name ?? ''}`}
            icon={<CheckCircle2 size={18} color={colors.onAccent} />}
            loading={busy}
            onPress={confirmJoin}
          />
          <PrimaryButton
            title="Cancel"
            color={colors.cream}
            textColor={colors.ink}
            disabled={busy}
            onPress={() => setPreview(null)}
          />
        </View>
      ) : (
        <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}>
          <View style={{ backgroundColor: colors.warm, borderRadius: 20, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: colors.border, gap: 10 }}>
            <T w="extra" size={14} color={colors.ink}>
              Join via QR Invite
            </T>
            <PrimaryButton
              title={scanBusy ? 'Reading QR invite...' : 'Scan QR Invite'}
              icon={<QrCode size={17} color={colors.onAccent} />}
              loading={scanBusy}
              onPress={scanQrInvite}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Or enter invite code"
                  value={inviteCode}
                  onChangeText={setInviteCode}
                  placeholder="e.g. PC-8K4M2P"
                  autoCapitalize="characters"
                />
              </View>
              <PrimaryButton
                title="Verify"
                small
                color={colors.sageDark}
                loading={scanBusy}
                disabled={!inviteCode.trim()}
                onPress={verifyCode}
                style={{ marginTop: 6 }}
              />
            </View>
          </View>

          <T w="extra" size={13} color={colors.mute} style={{ marginBottom: 8, letterSpacing: 0.4 }}>
            YOUR HOUSEHOLDS
          </T>
          {query.isLoading ? <ActivityIndicator color={colors.orange} /> : null}
          {query.isError ? <ErrorState message={errorMessage(query.error)} onRetry={query.refetch} /> : null}
          {query.data?.data?.map((h) => (
            <PressableScale
              key={h.id}
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${h.name}`}
              disabled={busy}
              onPress={() => (h.id === household?.id ? onClose() : run(() => switchHousehold(h.id)))}
              style={{ marginBottom: 8 }}>
              <Card style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <T size={26}>{h.emoji}</T>
                <View style={{ flex: 1 }}>
                  <T w="extra" size={16}>
                    {h.name}
                  </T>
                  <T w="regular" size={14} color={colors.mute}>
                    {h.members_count} {h.members_count === 1 ? 'member' : 'members'} · {h.pets_count} {h.pets_count === 1 ? 'pet' : 'pets'}
                  </T>
                </View>
                {h.id === household?.id ? <Check size={22} color={colors.sage} strokeWidth={3} /> : null}
              </Card>
            </PressableScale>
          ))}
          <View style={{ marginTop: 12 }}>
            <Field label="Create a new household" value={name} onChangeText={setName} placeholder="e.g. Beach House" maxLength={255} error={error} />
            <PrimaryButton title="Create household" loading={busy} disabled={!name.trim()} onPress={() => run(() => createHousehold({ name: name.trim() }).then(() => setName('')))} />
          </View>
        </ScrollView>
      )}
    </BottomSheet>
  );
}
