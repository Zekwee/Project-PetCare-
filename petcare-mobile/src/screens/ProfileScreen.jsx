import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeftRight,
  Bell,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  Flame,
  LogOut,
  Pencil,
  Settings,
  ShieldCheck,
  Sparkles,
  Syringe,
  Trash2,
  Trophy,
  UserPlus,
  Utensils,
} from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AddMemberSheet from '../components/AddMemberSheet';
import BottomSheet from '../components/BottomSheet';
import DeleteAccountSheet from '../components/DeleteAccountSheet';
import EditProfileSheet from '../components/EditProfileSheet';
import HouseholdSheet from '../components/HouseholdSheet';
import { Card, ErrorState, FadeIn, IconBox, PressableScale, PrimaryButton, Skeleton, T, Toggle, useDeferredRender } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDashboard, useMembers, usePrefs, useUpdatePrefs } from '../hooks/useApi';
import { errorMessage, filePart, householdApi } from '../services/api';
import { pushPermissionStatus, registerForPush } from '../services/push';
import { colors, shadow } from '../theme';
import { confirmDialog, notify } from '../utils/dialog';
import { chooseImageSource, pickImage } from '../utils/pickImage';

const ROLE_META = {
  owner: { label: 'Owner', bg: '#FEF3C7', text: '#B45309', border: '#FDE68A', Icon: Crown },
  caregiver: { label: 'Caregiver', bg: '#DDF1E8', text: '#2F6B55', border: '#B9E2D0', Icon: ShieldCheck },
  helper: { label: 'Pet helper', bg: '#F3EFEA', text: '#6E655F', border: '#E6DFD5', Icon: null },
};

const PRIVACY_URL = 'https://gist.github.com/Zekwee/b7dd77f3144b011c8ef85539ea2a15be';
const TERMS_URL = 'https://gist.github.com/Zekwee/f9c116dc8f886104e05246403c4e0a1f';

const TOGGLES = [
  {
    key: 'feeding',
    label: 'Feeding reminders',
    sub: 'Get notified before scheduled meal times',
    Icon: Utensils,
    bg: '#FFEDD5',
    tint: colors.orangeDark,
  },
  {
    key: 'medication',
    label: 'Medication reminders',
    sub: 'Alerts for vaccines, meds & vet follow-ups',
    Icon: Syringe,
    bg: '#DDF1E8',
    tint: colors.sageDark,
  },
  {
    key: 'weekly_summary',
    label: 'Weekly summary',
    sub: 'A recap of your household care streak & tasks',
    Icon: Calendar,
    bg: '#FEF3C7',
    tint: '#B45309',
  },
];

export default function ProfileScreen({ navigation }) {
  const insets = useSafeAreaInsets();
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsView, setSettingsView] = useState('menu');
  const bodyReady = useDeferredRender();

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

  const removeMember = async (m) => {
    const ok = await confirmDialog({
      title: `Remove ${m.name}?`,
      message: `They will lose access to ${activeHouse?.name ?? 'the household'}, its pets, and schedules. Their pending tasks become unassigned.`,
      confirmText: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    try {
      await householdApi.removeMember(m.id);
      await members.refetch();
    } catch (e) {
      notify('Could not remove member', errorMessage(e));
    }
  };

  const xp = dash.data?.xp;
  const streakDays = dash.data?.streak?.days ?? 0;
  const petCount = dash.data?.counts?.pets ?? 0;
  const memberCount = members.data?.length ?? 0;
  const isOwner = members.data?.some((m) => m.id === user?.id && m.role === 'owner') ?? false;
  const activeHouse = dash.data?.household ?? household;
  const maxed = !xp?.next_level_xp;
  const levelFloor = xp?.current_level_xp ?? 0;
  const levelSpan = Math.max(1, (xp?.next_level_xp ?? 0) - levelFloor);
  const inLevelXp = Math.max(0, (xp?.xp ?? 0) - levelFloor);
  const xpPct = Math.round((maxed ? 1 : inLevelXp / levelSpan) * 100);

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 190 }}
        refreshControl={<RefreshControl refreshing={members.isRefetching} onRefresh={refresh} tintColor="#FFFFFF" colors={[colors.orange]} />}>
        {/* Full-bleed cover hero — the photo itself is the curved surface, no wrapping card */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change cover photo"
          onPress={changeCover}
          style={[styles.coverHero, { paddingTop: insets.top + 14, minHeight: insets.top + 196 }]}>
          {user?.cover_photo_url ? (
            <Image source={{ uri: user.cover_photo_url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <LinearGradient
              colors={['#9A3412', '#C2410C', '#EA580C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          )}
          {/* Decorative paw watermark when there's no cover photo */}
          {!user?.cover_photo_url ? (
            <T size={110} style={styles.coverPaw} pointerEvents="none">
              🐾
            </T>
          ) : null}
          {/* Scrims keep the title & buttons readable over any photo */}
          <LinearGradient
            colors={['rgba(20,12,6,0.42)', 'rgba(20,12,6,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={[StyleSheet.absoluteFill, { height: 110 }]}
            pointerEvents="none"
          />
          <LinearGradient
            colors={['rgba(20,12,6,0)', 'rgba(20,12,6,0.36)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.coverScrimBottom}
            pointerEvents="none"
          />

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => {
              setSettingsView('menu');
              setMenuOpen(true);
            }}
            style={[styles.menuDotsBtn, { top: insets.top + 12 }]}>
            <Settings size={20} color="#FFFFFF" />
          </PressableScale>

          <View style={[styles.coverChip, { opacity: coverBusy ? 0.65 : 1 }]} pointerEvents="none">
            {coverBusy ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={14} color="#fff" />}
            <T w="extra" size={12} color="#FFFFFF">
              Cover
            </T>
          </View>
        </Pressable>

        {/* Avatar floats on the cover's bottom edge — straight onto the cream background */}
        <View style={styles.identityBlock}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Edit profile photo and name"
            onPress={() => setEditOpen(true)}
            style={styles.avatarRingWrap}>
            <View style={styles.avatarCircle}>
              {user?.avatar_photo_url ? (
                <Image source={{ uri: user.avatar_photo_url }} style={{ width: 92, height: 92 }} />
              ) : (
                <T size={44}>{user?.avatar ?? '🙂'}</T>
              )}
            </View>
            <View style={styles.avatarEditBadge}>
              <Pencil size={11} color="#FFFFFF" />
            </View>
          </PressableScale>

          <T w="black" size={24} style={{ marginTop: 10 }}>
            {user?.name ?? 'Pet Parent'}
          </T>
        </View>

        <View style={styles.bodyWrap}>
          {/* Airy stat tiles — separate small tiles, not one big container */}
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Open rewards and level details"
            onPress={() => navigation.navigate('Rewards')}>
            <View style={styles.statRow}>
              <View style={styles.statTile}>
                <View style={[styles.statIconWrap, { backgroundColor: '#FEF3C7' }]}>
                  <Sparkles size={15} color="#D97706" />
                </View>
                <T w="black" size={16}>
                  LVL {xp?.level ?? 1}
                </T>
                <T w="bold" size={11} color={colors.mute}>
                  {xp?.xp ?? 0} XP
                </T>
              </View>
              <View style={styles.statTile}>
                <View style={[styles.statIconWrap, { backgroundColor: '#FFEDD5' }]}>
                  <Flame size={15} color={colors.orangeDark} fill={colors.orangeDark} />
                </View>
                <T w="black" size={16}>
                  {streakDays} {streakDays === 1 ? 'Day' : 'Days'}
                </T>
                <T w="bold" size={11} color={colors.mute}>
                  Care Streak
                </T>
              </View>
              <View style={styles.statTile}>
                <View style={[styles.statIconWrap, { backgroundColor: '#DDF1E8' }]}>
                  <T size={14}>🐾</T>
                </View>
                <T w="black" size={16}>
                  {petCount} {petCount === 1 ? 'Pet' : 'Pets'}
                </T>
                <T w="bold" size={11} color={colors.mute}>
                  In Household
                </T>
              </View>
            </View>
          </PressableScale>

          {/* Slim standalone XP track — no card */}
          {xp ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="View level progress"
              onPress={() => navigation.navigate('Rewards')}>
              <View style={styles.xpRow}>
                <T w="extra" size={12} color={colors.orangeDark}>
                  {`Level ${xp.level}${xp.name ? ` · ${xp.name}` : ''}`}
                </T>
                <T w="bold" size={12} color={colors.mute}>
                  {maxed ? `${xp.xp} XP · Max level` : `${inLevelXp} / ${levelSpan} XP · ${xpPct}%`}
                </T>
              </View>
              <View style={styles.xpTrack}>
                <View style={[styles.xpFill, { width: `${xpPct}%` }]} />
              </View>
            </PressableScale>
          ) : null}

          {bodyReady ? (
          <>
          {/* Active Household Card */}
          <FadeIn delay={40}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Switch or join household"
              onPress={() => setHouseOpen(true)}>
              <Card style={styles.householdCard}>
                <View style={styles.householdEmojiBox}>
                  <T size={28}>{activeHouse?.emoji ?? '🏡'}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T w="bold" size={11} color={colors.orangeDark} style={{ letterSpacing: 0.6 }}>
                    ACTIVE HOUSEHOLD
                  </T>
                  <T w="black" size={18} numberOfLines={1} style={{ marginTop: 1 }}>
                    {activeHouse?.name ?? 'My Household'}
                  </T>
                  <T w="bold" size={13} color={colors.mute} style={{ marginTop: 2 }}>
                    {memberCount ? `${memberCount} ${memberCount === 1 ? 'member' : 'members'}` : 'Loading'} · {petCount} {petCount === 1 ? 'pet' : 'pets'}
                  </T>
                </View>
                <View style={styles.switchPill}>
                  <ArrowLeftRight size={14} color={colors.orangeDark} />
                  <T w="extra" size={13} color={colors.orangeDark}>
                    Switch
                  </T>
                </View>
              </Card>
            </PressableScale>
          </FadeIn>

          {/* Household Members Section */}
          <FadeIn delay={80}>
            <View style={styles.sectionHeaderRow}>
              <View>
                <T w="black" size={19}>
                  Household Members
                </T>
                <T w="bold" size={12} color={colors.mute}>
                  People caring for your pets together
                </T>
              </View>
              {isOwner ? (
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel="Invite or add household member"
                  onPress={() => setAddOpen(true)}
                  style={styles.inviteBtn}>
                  <UserPlus size={15} color="#FFFFFF" />
                  <T w="extra" size={13} color="#FFFFFF">
                    Invite
                  </T>
                </PressableScale>
              ) : null}
            </View>

            {members.isLoading ? <Skeleton height={140} radius={24} /> : null}
            {members.isError ? <ErrorState message={errorMessage(members.error)} onRetry={members.refetch} /> : null}
            {members.data ? (
              <Card style={{ overflow: 'hidden' }}>
                {members.data.map((m, i) => {
                  const meta = ROLE_META[m.role] ?? ROLE_META.helper;
                  const RoleIcon = meta.Icon;
                  const isYou = m.id === user?.id;
                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.memberRow,
                        i > 0 && { borderTopWidth: 1, borderTopColor: '#F2ECE1' },
                      ]}>
                      <View
                        style={[
                          styles.memberAvatar,
                          { borderColor: m.role === 'owner' ? '#F59E0B' : m.role === 'caregiver' ? colors.sage : '#E6DFD5' },
                        ]}>
                        {m.avatar_photo_url ? (
                          <Image source={{ uri: m.avatar_photo_url }} style={{ width: 44, height: 44 }} />
                        ) : (
                          <T size={22}>{m.avatar ?? '🙂'}</T>
                        )}
                      </View>

                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <T w="extra" size={16} numberOfLines={1}>
                            {m.name}
                          </T>
                          {isYou ? (
                            <View style={styles.youChip}>
                              <T w="black" size={10} color={colors.orangeDark}>
                                YOU
                              </T>
                            </View>
                          ) : null}
                        </View>
                        {m.email ? (
                          <T w="regular" size={12} color={colors.mute} numberOfLines={1}>
                            {m.email}
                          </T>
                        ) : null}
                      </View>

                      <View style={[styles.roleBadge, { backgroundColor: meta.bg, borderColor: meta.border }]}>
                        {RoleIcon ? <RoleIcon size={12} color={meta.text} /> : null}
                        <T w="extra" size={12} color={meta.text}>
                          {meta.label}
                        </T>
                      </View>
                      {isOwner && !isYou && m.role !== 'owner' ? (
                        <PressableScale
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${m.name} from household`}
                          onPress={() => removeMember(m)}
                          style={styles.removeBtn}>
                          <Trash2 size={14} color={colors.red} />
                        </PressableScale>
                      ) : null}
                    </View>
                  );
                })}
              </Card>
            ) : null}
          </FadeIn>

          {/* Rewards & Achievements Banner */}
          <FadeIn delay={110}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Rewards and achievements"
              onPress={() => navigation.navigate('Rewards')}>
              <LinearGradient
                colors={['#9A3412', '#C2410C', '#EA580C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.rewardsBanner, shadow]}>
                <View style={styles.rewardsIconCircle}>
                  <Trophy size={22} color="#F59E0B" />
                </View>
                <View style={{ flex: 1 }}>
                  <T w="black" size={17} color="#FFFFFF">
                    Rewards & Achievements
                  </T>
                  <T w="bold" size={12} color="rgba(255,255,255,0.86)" style={{ marginTop: 2 }}>
                    View your care badges, XP milestones & streaks
                  </T>
                </View>
                <ChevronRight size={22} color="#FFFFFF" />
              </LinearGradient>
            </PressableScale>
          </FadeIn>

          </>
          ) : <Skeleton height={220} radius={24} />}
        </View>
      </ScrollView>

      <BottomSheet
        visible={menuOpen}
        onClose={() => {
          setMenuOpen(false);
          setSettingsView('menu');
        }}
        title={settingsView === 'notifications' ? 'Notifications' : 'Settings'}>
        {settingsView === 'notifications' ? (
          <>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Back to settings"
              onPress={() => setSettingsView('menu')}
              style={styles.menuRow}>
              <View style={[styles.menuIconWrap, { backgroundColor: '#F3EFEA' }]}>
                <ChevronLeft size={17} color={colors.ink} />
              </View>
              <T w="extra" size={15} style={{ flex: 1 }}>
                Back to Settings
              </T>
            </PressableScale>

            {push === 'denied' || push === 'undetermined' ? (
              <Card style={{ padding: 14, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFF7ED' }}>
                <IconBox bg="#FFEDD5" size={42}>
                  <Bell size={20} color={colors.orangeDark} />
                </IconBox>
                <View style={{ flex: 1, gap: 6 }}>
                  <T w="bold" size={13} color={colors.ink}>
                    {push === 'denied'
                      ? 'Notifications are off. Enable them in Settings for care reminders.'
                      : 'Turn on push notifications to get friendly care reminders.'}
                  </T>
                  <PrimaryButton
                    title={push === 'denied' ? 'Open Settings' : 'Enable notifications'}
                    small
                    onPress={enablePush}
                    style={{ alignSelf: 'flex-start' }}
                  />
                </View>
              </Card>
            ) : null}

            {prefs.isError ? <ErrorState message={errorMessage(prefs.error)} onRetry={prefs.refetch} /> : null}
            {prefs.data ? (
              <Card style={{ overflow: 'hidden' }}>
                {TOGGLES.map(({ key, label, sub, Icon, bg, tint }, i) => (
                  <View
                    key={key}
                    style={[
                      styles.prefRow,
                      i > 0 && { borderTopWidth: 1, borderTopColor: '#F2ECE1' },
                    ]}>
                    <IconBox bg={bg} size={42}>
                      <Icon size={19} color={tint} />
                    </IconBox>
                    <View style={{ flex: 1 }}>
                      <T w="extra" size={15}>
                        {label}
                      </T>
                      <T w="regular" size={12} color={colors.mute} style={{ marginTop: 1 }}>
                        {sub}
                      </T>
                    </View>
                    <Toggle
                      label={label}
                      value={!!prefs.data[key]}
                      onValueChange={(value) => updatePrefs.mutate({ [key]: value })}
                    />
                  </View>
                ))}
              </Card>
            ) : null}
            {updatePrefs.isError ? (
              <T w="bold" size={13} color={colors.red} style={{ marginTop: 8 }}>
                {errorMessage(updatePrefs.error)}
              </T>
            ) : null}
          </>
        ) : (
          <>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Notification settings"
              onPress={() => setSettingsView('notifications')}
              style={styles.menuRow}>
              <View style={[styles.menuIconWrap, { backgroundColor: '#FFEDD5' }]}>
                <Bell size={17} color={colors.orangeDark} />
              </View>
              <View style={{ flex: 1 }}>
                <T w="extra" size={15}>
                  Notifications
                </T>
                <T w="regular" size={12} color={colors.mute} style={{ marginTop: 1 }}>
                  Reminders, push alerts & weekly summary
                </T>
              </View>
              <ChevronRight size={18} color={colors.mute} />
            </PressableScale>

            <PressableScale
              accessibilityRole="button"
              onPress={() => {
                setMenuOpen(false);
                Linking.openURL(PRIVACY_URL);
              }}
              style={styles.menuRow}>
              <View style={[styles.menuIconWrap, { backgroundColor: '#DDF1E8' }]}>
                <ShieldCheck size={17} color={colors.sageDark} />
              </View>
              <View style={{ flex: 1 }}>
                <T w="extra" size={15}>
                  Privacy Policy
                </T>
                <T w="regular" size={12} color={colors.mute} style={{ marginTop: 1 }}>
                  How we handle your data
                </T>
              </View>
              <ChevronRight size={18} color={colors.mute} />
            </PressableScale>

            <PressableScale
              accessibilityRole="button"
              onPress={() => {
                setMenuOpen(false);
                Linking.openURL(TERMS_URL);
              }}
              style={styles.menuRow}>
              <View style={[styles.menuIconWrap, { backgroundColor: '#E4ECFB' }]}>
                <FileText size={17} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <T w="extra" size={15}>
                  Terms of Service
                </T>
                <T w="regular" size={12} color={colors.mute} style={{ marginTop: 1 }}>
                  Rules for using PetCare+
                </T>
              </View>
              <ChevronRight size={18} color={colors.mute} />
            </PressableScale>

            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Log out"
              onPress={() => {
                setMenuOpen(false);
                logout();
              }}
              style={styles.menuRow}>
              <View style={[styles.menuIconWrap, { backgroundColor: '#F3EFEA' }]}>
                <LogOut size={17} color={colors.ink} />
              </View>
              <T w="extra" size={15} style={{ flex: 1 }}>
                Log out
              </T>
            </PressableScale>

            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Delete account"
              onPress={() => {
                setMenuOpen(false);
                setDeleteOpen(true);
              }}
              style={styles.menuRow}>
              <View style={[styles.menuIconWrap, { backgroundColor: '#FEE2E2' }]}>
                <Trash2 size={17} color={colors.red} />
              </View>
              <T w="extra" size={15} color={colors.red} style={{ flex: 1 }}>
                Delete account
              </T>
            </PressableScale>
          </>
        )}
      </BottomSheet>
      <HouseholdSheet visible={houseOpen} onClose={() => setHouseOpen(false)} />
      <AddMemberSheet visible={addOpen} onClose={() => setAddOpen(false)} />
      <EditProfileSheet visible={editOpen} onClose={() => setEditOpen(false)} />
      <DeleteAccountSheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  coverHero: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    overflow: 'hidden',
    backgroundColor: '#B45309',
  },
  coverPaw: {
    position: 'absolute',
    right: -18,
    bottom: 6,
    opacity: 0.16,
    transform: [{ rotate: '-18deg' }],
  },
  coverScrimBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 76,
  },
  menuDotsBtn: {
    position: 'absolute',
    right: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(28, 22, 18, 0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  coverChip: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(28, 22, 18, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    minHeight: 56,
  },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityBlock: {
    alignItems: 'center',
    marginTop: -48,
    paddingHorizontal: 20,
  },
  avatarRingWrap: {
    position: 'relative',
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 4,
    borderColor: colors.cream,
  },
  avatarEditBadge: {
    position: 'absolute',
    right: 2,
    bottom: 4,
    width: 27,
    height: 27,
    borderRadius: 14,
    backgroundColor: colors.orangeDark,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: colors.cream,
  },
  bodyWrap: {
    paddingHorizontal: 20,
    marginTop: 18,
    gap: 18,
  },
  statRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statTile: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.white,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: '#EDE5D8',
  },
  statIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  xpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  xpTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EFE6D8',
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#F59E0B',
  },
  householdCard: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFF5E9',
    borderWidth: 1,
    borderColor: '#F5DFC6',
  },
  householdEmojiBox: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F3E3D0',
  },
  switchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F3D9BC',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  inviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: colors.orangeDark,
  },
  memberRow: {
    padding: 14,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FDE7C8',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
  },
  youChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FFEDD5',
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  removeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginLeft: 8,
  },
  rewardsBanner: {
    borderRadius: 24,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rewardsIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  prefRow: {
    padding: 14,
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
