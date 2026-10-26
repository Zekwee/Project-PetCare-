import { Camera, ChevronRight, Trophy } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AddMemberSheet from '../components/AddMemberSheet';
import DeleteAccountSheet from '../components/DeleteAccountSheet';
import EditProfileSheet from '../components/EditProfileSheet';
import HouseholdSheet from '../components/HouseholdSheet';
import { Card, ErrorState, PressableScale, PrimaryButton, ScreenHeader, SectionTitle, Skeleton, T, Toggle } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { chooseImageSource, pickImage } from '../utils/pickImage';
import { useDashboard, useMembers, usePrefs, useUpdatePrefs } from '../hooks/useApi';
import { errorMessage, filePart } from '../services/api';
import { notify } from '../utils/dialog';
import { pushPermissionStatus, registerForPush } from '../services/push';
import { colors } from '../theme';

const ROLE = { owner: 'Owner', caregiver: 'Caregiver', helper: 'Pet helper' };
const PRIVACY_URL = 'https://gist.github.com/Zekwee/b7dd77f3144b011c8ef85539ea2a15be';
const TERMS_URL = 'https://gist.github.com/Zekwee/f9c116dc8f886104e05246403c4e0a1f';
const TOGGLES = [
  ['feeding', 'Feeding reminders'],
  ['medication', 'Medication reminders'],
  ['weekly_summary', 'Weekly summary'],
];

export default function ProfileScreen({ navigation }) {
  const { user, household, logout, updateProfile, syncHousehold } = useAuth();
  const members = useMembers();
  const prefs = usePrefs();
  const dash = useDashboard();
  const updatePrefs = useUpdatePrefs();
  const [houseOpen, setHouseOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [push, setPush] = useState('unknown');

  useEffect(() => {
    if (dash.data?.household?.id && dash.data.household.id !== household?.id) {
      syncHousehold(dash.data.household);
    }
  }, [dash.data?.household, household?.id, syncHousehold]);

  const checkPush = useCallback(() => pushPermissionStatus().then(setPush), []);
  useEffect(() => {
    checkPush();
  }, [checkPush]);

  const enablePush = async () => {
    if (push === 'denied') return Linking.openSettings();
    setPush(await registerForPush());
  };

  const refresh = () => Promise.all([members.refetch(), prefs.refetch(), dash.refetch()]);

  const changeCover = () =>
    chooseImageSource(async (source) => {
      const asset = await pickImage(source, { allowsEditing: true, aspect: [3, 2], quality: 0.7 });
      if (!asset) return;
      setCoverBusy(true);
      try {
        const body = new FormData();
        body.append('cover', await filePart(asset, 'cover.jpg'));
        await updateProfile(body);
      } catch (e) {
        notify('Could not update cover', errorMessage(e));
      } finally {
        setCoverBusy(false);
      }
    }, 'Cover photo');

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 190 }} refreshControl={<RefreshControl refreshing={members.isRefetching} onRefresh={refresh} tintColor={colors.orange} colors={[colors.orange]} />}>
        <ScreenHeader title="Profile" subtitle="Household & preferences" right={<PrimaryButton title="Edit" small onPress={() => setEditOpen(true)} />} />
        <Pressable accessibilityRole="button" accessibilityLabel="Change cover photo" onPress={changeCover} style={{ height: 200, backgroundColor: '#EBD6BC', overflow: 'hidden' }}>
          {user?.cover_photo_url ? <Image source={{ uri: user.cover_photo_url }} style={{ width: '100%', height: 200 }} resizeMode="cover" /> : null}
          <View style={{ position: 'absolute', right: 14, bottom: 14, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', opacity: coverBusy ? 0.6 : 1 }}>
            {coverBusy ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={18} color="#fff" />}
          </View>
        </Pressable>
        <View style={{ alignItems: 'center', marginTop: -48 }}>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 4, borderColor: colors.cream }}>
            {user?.avatar_photo_url ? <Image source={{ uri: user.avatar_photo_url }} style={{ width: 88, height: 88 }} /> : <T size={44}>{user?.avatar ?? '🙂'}</T>}
          </View>
          <T w="extra" size={20} style={{ marginTop: 2 }}>
            {user?.name}
          </T>
        </View>
        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          <Card style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFF1E0' }}>
            <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <T size={28}>{dash.data?.household?.emoji ?? household?.emoji ?? '🏡'}</T>
            </View>
            <View style={{ flex: 1 }}>
              <T w="extra" size={18} numberOfLines={1}>
                {dash.data?.household?.name ?? household?.name}
              </T>
              <T w="regular" size={14} color={colors.mute}>
                {members.data ? `${members.data.length} members` : ' '} · {dash.data ? `${dash.data.counts.pets} pets` : ' '}
              </T>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Switch or join household" onPress={() => setHouseOpen(true)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <T w="extra" size={14} color={colors.orangeDark}>
                Switch / Join
              </T>
            </Pressable>
          </Card>

          <View>
            <SectionTitle right={<PrimaryButton title="Invite / Add" small onPress={() => setAddOpen(true)} />}>Members</SectionTitle>
            {members.isLoading ? <Skeleton height={120} radius={24} /> : null}
            {members.isError ? <ErrorState message={errorMessage(members.error)} onRetry={members.refetch} /> : null}
            {members.data ? (
              <Card>
                {members.data.map((m, i) => (
                  <View key={m.id} style={{ padding: 14, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.track }}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FDE7C8', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                      {m.avatar_photo_url ? <Image source={{ uri: m.avatar_photo_url }} style={{ width: 40, height: 40 }} /> : <T size={20}>{m.avatar}</T>}
                    </View>
                    <T w="extra" size={16} style={{ flex: 1 }}>
                      {m.name}
                      {m.id === user?.id ? ' (you)' : ''}
                    </T>
                    <View style={{ backgroundColor: colors.neutral, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <T w="extra" size={13} color={colors.mute}>
                        {ROLE[m.role] ?? m.role}
                      </T>
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>

          <PressableScale accessibilityRole="button" accessibilityLabel="Rewards and achievements" onPress={() => navigation.navigate('Rewards')} style={{ minHeight: 56, borderRadius: 24, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.orangeDark }}>
            <Trophy size={22} color="#fff" />
            <T w="extra" size={16} color="#fff" style={{ flex: 1 }}>
              Rewards & Achievements
            </T>
            <ChevronRight size={22} color="#fff" />
          </PressableScale>

          <View>
            <SectionTitle>Notifications</SectionTitle>
            {push === 'denied' || push === 'undetermined' ? (
              <Card style={{ padding: 14, marginBottom: 12, gap: 8 }}>
                <T w="bold" size={14} color={colors.mute}>
                  {push === 'denied' ? 'Notifications are turned off for PetCare+. Turn them on in Settings to get friendly care reminders.' : 'Turn on notifications to get friendly care reminders.'}
                </T>
                <PrimaryButton title={push === 'denied' ? 'Open Settings' : 'Enable notifications'} small onPress={enablePush} style={{ alignSelf: 'flex-start' }} />
              </Card>
            ) : null}
            {prefs.isError ? <ErrorState message={errorMessage(prefs.error)} onRetry={prefs.refetch} /> : null}
            {prefs.data ? (
              <Card>
                {TOGGLES.map(([key, label], i) => (
                  <View key={key} style={{ padding: 14, minHeight: 56, flexDirection: 'row', alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: colors.track }}>
                    <T w="extra" size={15} style={{ flex: 1 }}>
                      {label}
                    </T>
                    <Toggle label={label} value={!!prefs.data[key]} onValueChange={(value) => updatePrefs.mutate({ [key]: value })} />
                  </View>
                ))}
              </Card>
            ) : null}
            {updatePrefs.isError ? (
              <T w="bold" size={13} color={colors.red} style={{ marginTop: 8 }}>
                {errorMessage(updatePrefs.error)}
              </T>
            ) : null}
          </View>

          <PrimaryButton title="Log out" color="#9A9189" onPress={logout} />
          <PrimaryButton title="Delete account" small color="transparent" textColor={colors.red} onPress={() => setDeleteOpen(true)} />
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20 }}>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} style={{ minHeight: 32, justifyContent: 'center' }}>
              <T w="bold" size={12} color={colors.mute}>
                Privacy Policy
              </T>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)} style={{ minHeight: 32, justifyContent: 'center' }}>
              <T w="bold" size={12} color={colors.mute}>
                Terms of Service
              </T>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <HouseholdSheet visible={houseOpen} onClose={() => setHouseOpen(false)} />
      <AddMemberSheet visible={addOpen} onClose={() => setAddOpen(false)} />
      <EditProfileSheet visible={editOpen} onClose={() => setEditOpen(false)} />
      <DeleteAccountSheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </SafeAreaView>
  );
}
