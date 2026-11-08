import { Bell, Clock, FileText, Home, PawPrint, Syringe, Trophy, Utensils, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';

import { useDashboard, useNotifications, useTasks } from '../hooks/useApi';
import useFadingList from '../hooks/useFadingList';
import { notificationsApi } from '../services/api';
import { colors } from '../theme';
import { dayRange, formatDate, formatTime, timeAgo } from '../utils/format';
import { Card, EmptyState, PressableScale, T, useReducedMotion } from './ui';

const KIND_STYLE = {
  pet: { Icon: PawPrint, tint: colors.orangeDark },
  schedule: { Icon: Clock, tint: colors.sageDark },
  rewards: { Icon: Trophy, tint: colors.orangeDark },
  household: { Icon: Home, tint: colors.sageDark },
  task: { Icon: FileText, tint: colors.mute },
  late: { Icon: Clock, tint: colors.red },
  feeding: { Icon: Utensils, tint: colors.orangeDark },
  record: { Icon: Syringe, tint: colors.sageDark },
  bell: { Icon: Bell, tint: colors.mute },
};

function NotifIcon({ kind }) {
  const { Icon, tint } = KIND_STYLE[kind] ?? KIND_STYLE.bell;
  return (
    <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={20} color={tint} strokeWidth={2} />
    </View>
  );
}

function buildItems(taskList, data, dbNotifs) {
    const now = Date.now();
    const out = (dbNotifs ?? []).map((n) => ({
      key: `n-${n.id}`,
      kind: KIND_STYLE[n.data?.screen] ? n.data.screen : n.data?.kind === 'household' ? 'household' : 'bell',
      title: n.title,
      body: n.body,
      petId: n.data?.pet_id,
      schedule: n.data?.screen === 'schedule',
      date: n.data?.date,
      notifId: n.id,
      unread: !n.read_at,
      time: n.created_at,
      taskId: n.data?.task_id,
      feedPetId: n.data?.kind === 'feeding' ? n.data?.pet_id : undefined,
    }));
    const taskIds = new Set(out.map((o) => o.taskId).filter(Boolean));
    const feedPetIds = new Set(out.map((o) => o.feedPetId).filter(Boolean));
    (taskList ?? []).filter((t) => !t.completed_at && !taskIds.has(t.id)).forEach((t) => {
      const late = new Date(t.due_at).getTime() < now;
      out.push({ key: `task-${t.id}`, kind: late ? 'late' : 'task', title: late ? 'Task overdue' : 'Task today', body: `${t.title}${t.pet_name ? ` · ${t.pet_name}` : ''} at ${formatTime(t.due_at)}`, schedule: true, time: t.due_at });
    });
    (data?.pets ?? []).filter((p) => p.status?.key === 'needs_feeding' && !feedPetIds.has(p.id)).forEach((p) =>
      out.push({ key: `feed-${p.id}`, kind: 'feeding', title: 'Mealtime check-in', body: `${p.name} could use a meal.`, petId: p.id }),
    );
    const soon = Date.now() + 3 * 86400000;
    (data?.upcoming_care ?? []).filter((r) => new Date(`${r.next_due_date}T00:00:00`).getTime() <= soon).forEach((r) =>
      out.push({ key: `rec-${r.id}`, kind: 'record', title: 'Care coming up', body: `${r.title}${r.pet_name ? ` for ${r.pet_name}` : ''} is due ${formatDate(r.next_due_date)}.`, petId: r.pet_id }),
    );
  return out;
}

function FadeRow({ itemKey, leaving, onGone, children }) {
  const [opacity] = useState(() => new Animated.Value(0));
  const reduced = useReducedMotion();
  useEffect(() => {
    const duration = reduced ? 120 : leaving ? 220 : 180;
    Animated.timing(opacity, { toValue: leaving ? 0 : 1, duration, useNativeDriver: true }).start(({ finished }) => {
      if (leaving && finished) onGone(itemKey);
    });
  }, [leaving, opacity, onGone, itemKey, reduced]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

export default function NotificationBell({ onOpenSchedule, onOpenPet, light = false }) {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const dash = useDashboard();
  const tasks = useTasks(dayRange(new Date()));
  const notifs = useNotifications();

  const liveItems = buildItems(tasks.data, dash.data, notifs.data?.data);
  const [items, onGone] = useFadingList(liveItems, open);
  const badge = (notifs.data?.unread ?? 0) + liveItems.filter((i) => !i.notifId).length;

  const openPanel = () => {
    setOpen(true);
    if ((notifs.data?.unread ?? 0) > 0) {
      notificationsApi.readAll().then(() => qc.invalidateQueries({ queryKey: ['notifications'] })).catch(() => {});
    }
  };

  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Notifications, ${badge} new`}
        onPress={openPanel}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: light ? 'rgba(255,255,255,0.18)' : colors.white,
          borderWidth: light ? 1 : 0,
          borderColor: light ? 'rgba(255,255,255,0.28)' : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Bell size={21} color={light ? colors.onAccent : colors.orange} fill={light ? colors.onAccent : colors.orange} />
        {badge ? (
          <View style={{ position: 'absolute', top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: light ? 1.5 : 0, borderColor: colors.orangeDark }}>
            <T w="extra" size={11} color={colors.onAccent}>
              {badge > 9 ? '9+' : badge}
            </T>
          </View>
        ) : null}
      </PressableScale>
      {open ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
          <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setOpen(false)}>
            <View
              accessibilityViewIsModal
              onStartShouldSetResponder={() => true}
              style={{ marginTop: insets.top + 8, marginHorizontal: 12, maxHeight: '70%', backgroundColor: colors.cream, borderRadius: 20, padding: 16, alignSelf: 'center', width: '100%', maxWidth: 640 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                <T w="black" size={20} style={{ flex: 1 }}>
                  Notifications
                </T>
                <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => setOpen(false)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <X size={22} color={colors.mute} />
                </PressableScale>
              </View>
              <ScrollView>
          {items.length === 0 ? <EmptyState icon={<Bell size={34} color={colors.orangeDark} strokeWidth={1.8} />} title="All caught up" message="No reminders right now." /> : null}
          {items.map((n) => (
            <FadeRow key={n.key} itemKey={n.key} leaving={n.leaving} onGone={onGone}>
              <PressableScale
                accessibilityRole="button"
                disabled={n.leaving}
                onPress={() => {
                  if (n.notifId) notificationsApi.read(n.notifId).then(() => qc.invalidateQueries({ queryKey: ['notifications'] })).catch(() => {});
                  setOpen(false);
                  if (n.petId) onOpenPet?.(n.petId);
                  else if (n.schedule) onOpenSchedule?.(n.date);
                }}
                style={{ marginBottom: 8 }}>
                <Card style={{ padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', elevation: 0, shadowOpacity: 0, borderWidth: 1, borderColor: colors.ink }}>
                  <NotifIcon kind={n.kind} />
                  <View style={{ flex: 1 }}>
                    <T w="extra" size={15} numberOfLines={2}>
                      {n.title}
                    </T>
                    <T w="regular" size={14} color={colors.mute} numberOfLines={3}>
                      {n.body}
                    </T>
                    {n.time ? (
                      <T w="regular" size={12} color={colors.mute} style={{ marginTop: 2 }}>
                        {timeAgo(n.time)}
                      </T>
                    ) : null}
                  </View>
                  {n.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.orange }} /> : null}
                </Card>
              </PressableScale>
            </FadeRow>
          ))}
              </ScrollView>
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}
