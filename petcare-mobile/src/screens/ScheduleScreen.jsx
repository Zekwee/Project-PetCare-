import { useQueryClient } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { Calendar as CalendarIcon, Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AddTaskSheet from '../components/AddTaskSheet';
import BottomSheet from '../components/BottomSheet';
import TaskItem, { taskIcons } from '../components/TaskItem';
import { Card, EmptyState, ErrorState, FadeIn, IconBox, PressableScale, PrimaryButton, ScreenHeader, Skeleton, StatusPill, T, useDeferredRender } from '../components/ui';
import { refreshData, useCompleteTask, useTasks } from '../hooks/useApi';
import { errorMessage, taskApi } from '../services/api';
import { colors, taskTypes } from '../theme';
import { confirmDialog, notify } from '../utils/dialog';
import { formatDate, formatLongDay, formatMonthYear, formatTime, monthGrid, monthRange, toDateKey } from '../utils/format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const shiftMonths = (d, delta) => new Date(d.getFullYear(), d.getMonth() + delta, 1);

export default function ScheduleScreen({ route }) {
  const [day, setDay] = useState(() => new Date());
  const [month, setMonth] = useState(() => new Date());
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const targetDate = route?.params?.date;

  useEffect(() => {
    if (targetDate) {
      const parsed = new Date(targetDate);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDay(parsed);
      setMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
      setDayModalOpen(true);
    }
  }, [targetDate]);

  const [addOpen, setAddOpen] = useState(false);
  const [manage, setManage] = useState(null);
  const [deletingTask, setDeletingTask] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const qc = useQueryClient();
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const bodyReady = useDeferredRender();
  const todayKey = toDateKey(new Date());
  const selectedKey = toDateKey(day);
  const weeks = useMemo(() => monthGrid(month), [month]);
  const rangeParams = useMemo(() => monthRange(month), [month]);
  const tasks = useTasks(rangeParams);
  const complete = useCompleteTask();

  const tasksByDate = useMemo(() => {
    const map = {};
    for (const t of tasks.data ?? []) {
      const k = toDateKey(new Date(t.due_at));
      if (!map[k]) map[k] = [];
      map[k].push(t);
    }
    return map;
  }, [tasks.data]);

  const [completingIds, setCompletingIds] = useState([]);
  const dayList = tasksByDate[selectedKey] ?? [];
  const pending = dayList.filter((t) => !t.completed_at || completingIds.includes(t.id));
  const done = dayList.filter((t) => t.completed_at && !completingIds.includes(t.id));

  const chime = useAudioPlayer(require('../../assets/sounds/mark-done.wav'));
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);

  const onComplete = (task) => {
    try {
      chime.pause();
      chime.seekTo(0)?.catch(() => {});
      chime.play();
    } catch {
      // sound is best-effort
    }
    const estXp = task.xp ?? taskTypes[task.type]?.xp ?? 10;
    setToast(`+${estXp} XP · nice work!`);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);

    setCompletingIds((ids) => (ids.includes(task.id) ? ids : [...ids, task.id]));
    setTimeout(() => {
      setCompletingIds((ids) => ids.filter((id) => id !== task.id));
    }, 260);

    complete.mutate(task.id, {
      onError: () => {
        setCompletingIds((ids) => ids.filter((id) => id !== task.id));
        setToast(null);
      },
    });
  };

  const handleSelectDate = (d) => {
    setDay(d);
    if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) {
      setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    }
    setDayModalOpen(true);
  };

  const jumpToToday = () => {
    const now = new Date();
    setDay(now);
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScreenHeader
        title="Schedule"
        subtitle={`${formatLongDay(day)} · ${pending.length} to do`}
        right={<PrimaryButton title="Task" small icon={<Plus size={17} color={colors.onAccent} strokeWidth={3} />} onPress={() => setAddOpen(true)} />}
      />

      {toast ? (
        <FadeIn>
          <View accessibilityRole="alert" style={{ marginHorizontal: 20, marginBottom: 8, backgroundColor: colors.pill.okBg, borderRadius: 16, padding: 10 }}>
            <T w="extra" size={14} color={colors.sageDark} style={{ textAlign: 'center' }}>
              {toast}
            </T>
          </View>
        </FadeIn>
      ) : null}

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 190, gap: 16 }}
        refreshControl={<RefreshControl refreshing={tasks.isRefetching} onRefresh={tasks.refetch} tintColor={colors.orange} colors={[colors.orange]} />}>
        {!bodyReady ? <Skeleton height={430} radius={24} /> : null}
        {bodyReady ? (
        <View style={{ backgroundColor: colors.white, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              paddingVertical: 12,
              backgroundColor: colors.warm,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => setMonth((m) => shiftMonths(m, -1))}
              style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border }}>
              <ChevronLeft size={20} color={colors.ink} />
            </PressableScale>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T w="black" size={18} color={colors.ink}>
                {formatMonthYear(month)}
              </T>
              {selectedKey !== todayKey ? (
                <PressableScale
                  accessibilityRole="button"
                  onPress={jumpToToday}
                  style={{ backgroundColor: colors.orange, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <T w="extra" size={11} color={colors.onAccent}>
                    Today
                  </T>
                </PressableScale>
              ) : null}
            </View>

            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => setMonth((m) => shiftMonths(m, 1))}
              style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border }}>
              <ChevronRight size={20} color={colors.ink} />
            </PressableScale>
          </View>

          <View style={{ flexDirection: 'row', backgroundColor: colors.cream, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            {WEEKDAYS.map((w) => (
              <View key={w} style={{ flex: 1, paddingVertical: 8, alignItems: 'center' }}>
                <T w="extra" size={11} color={colors.mute} style={{ letterSpacing: 0.4 }}>
                  {w}
                </T>
              </View>
            ))}
          </View>

          {weeks.map((week, wIdx) => (
            <View
              key={wIdx}
              style={{
                flexDirection: 'row',
                borderTopWidth: wIdx === 0 ? 0 : 1,
                borderTopColor: colors.border,
              }}>
              {week.map((d, dIdx) => {
                const k = toDateKey(d);
                const inMonth = d.getMonth() === month.getMonth();
                const isSelected = k === selectedKey;
                const isToday = k === todayKey;
                const cellTasks = tasksByDate[k] ?? [];
                const cellPending = cellTasks.filter((t) => !t.completed_at);

                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatLongDay(d)}, ${cellTasks.length} tasks`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => handleSelectDate(d)}
                    style={({ pressed }) => ({
                      flex: 1,
                      minHeight: 78,
                      padding: 4,
                      borderLeftWidth: dIdx === 0 ? 0 : 1,
                      borderLeftColor: colors.border,
                      backgroundColor: isSelected ? colors.warm : inMonth ? colors.white : colors.cream,
                      opacity: (inMonth ? 1 : 0.48) * (pressed ? 0.55 : 1),
                    })}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
                      <View
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isSelected ? colors.orange : isToday ? colors.peach : 'transparent',
                          borderWidth: isToday && !isSelected ? 1.5 : 0,
                          borderColor: colors.orange,
                        }}>
                        <T w="black" size={12} color={isSelected ? colors.onAccent : isToday ? colors.orangeDark : colors.ink}>
                          {d.getDate()}
                        </T>
                      </View>
                      {cellPending.length > 0 ? (
                        <View style={{ backgroundColor: colors.orange, borderRadius: 999, minWidth: 16, height: 16, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' }}>
                          <T w="black" size={9} color={colors.onAccent}>
                            {cellPending.length}
                          </T>
                        </View>
                      ) : null}
                    </View>

                    <View style={{ gap: 2 }}>
                      {cellTasks.slice(0, 2).map((t) => {
                        const doneTask = !!t.completed_at;
                        const bg = doneTask ? colors.sagePale : (taskTypes[t.type]?.bg ?? colors.peach);
                        const ink = doneTask ? colors.sageDark : (taskTypes[t.type]?.ink ?? colors.ink);
                        return (
                          <View
                            key={t.id}
                            style={{
                              backgroundColor: bg,
                              borderRadius: 5,
                              paddingHorizontal: 4,
                              paddingVertical: 2,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 2,
                            }}>
                            {doneTask ? <Check size={8} color={colors.sageDark} strokeWidth={3} /> : null}
                            <T
                              w="bold"
                              size={9}
                              color={ink}
                              numberOfLines={1}
                              style={{ flex: 1, textDecorationLine: doneTask ? 'line-through' : 'none' }}>
                              {t.title}
                            </T>
                          </View>
                        );
                      })}
                      {cellTasks.length > 2 ? (
                        <T w="extra" size={10} color={colors.orangeDark} style={{ paddingLeft: 2 }}>
                          +{cellTasks.length - 2} more
                        </T>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        ) : null}
        {bodyReady && tasks.isLoading ? (
          <Skeleton height={84} radius={22} />
        ) : bodyReady ? (
          <FadeIn key={selectedKey}>
            <PressableScale
              accessibilityRole="button"
              onPress={() => setDayModalOpen(true)}
              style={{ backgroundColor: colors.white, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBox bg={colors.peach} size={44}>
                <CalendarIcon size={20} color={colors.orangeDark} />
              </IconBox>
              <View style={{ flex: 1, gap: 2 }}>
                <T w="black" size={16} color={colors.ink}>
                  {formatLongDay(day)}
                </T>
                <T w="regular" size={13} color={colors.mute}>
                  {dayList.length === 0
                    ? 'No tasks scheduled — tap to add or view'
                    : `${pending.length} to do · ${done.length} completed — tap to view`}
                </T>
              </View>
              <View style={{ backgroundColor: colors.orangeDark, borderRadius: 999, minHeight: 36, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}>
                <T w="extra" size={14} color={colors.onAccent}>
                  Open
                </T>
              </View>
            </PressableScale>
          </FadeIn>
        ) : null}
        {bodyReady && tasks.isError ? <ErrorState message={errorMessage(tasks.error)} onRetry={tasks.refetch} /> : null}
      </ScrollView>

      <BottomSheet
        visible={dayModalOpen && !manage && !addOpen && !editTask}
        onClose={() => setDayModalOpen(false)}
        title={formatLongDay(day)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <StatusPill label={`${pending.length} to do`} ok={pending.length === 0} />
          {done.length > 0 ? <StatusPill label={`${done.length} done`} ok /> : null}
        </View>

        {complete.isError ? (
          <T w="bold" size={13} color={colors.red} style={{ marginBottom: 8 }}>
            {errorMessage(complete.error)}
          </T>
        ) : null}

        <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
          {dayList.length === 0 ? (
            <EmptyState
              icon={<CalendarIcon size={34} color={colors.orangeDark} strokeWidth={1.8} />}
              title="A quiet day"
              message="No tasks scheduled for this date."
              action={<PrimaryButton title="Add a task" small onPress={() => setAddOpen(true)} />}
            />
          ) : (
            <FadeIn>
              {pending.map((t, i) => (
                <TaskItem
                  key={t.id}
                  task={t}
                  next={i === 0}
                  busy={complete.isPending && complete.variables === t.id}
                  onComplete={onComplete}
                  onManage={setManage}
                />
              ))}

              {done.length > 0 ? (
                <View style={{ marginTop: pending.length > 0 ? 8 : 0 }}>
                  <T w="extra" size={12} color={colors.mute} style={{ marginBottom: 8, letterSpacing: 0.4 }}>
                    COMPLETED ({done.length})
                  </T>
                  {done.map((t) => (
                    <TaskItem key={t.id} task={t} next={false} busy={false} onComplete={onComplete} onManage={setManage} />
                  ))}
                </View>
              ) : null}
            </FadeIn>
          )}
        </ScrollView>
      </BottomSheet>

      <AddTaskSheet visible={addOpen} onClose={() => setAddOpen(false)} date={day} />
      <AddTaskSheet visible={!!editTask} onClose={() => setEditTask(null)} date={day} task={editTask} />

      {manage ? (
        <BottomSheet visible onClose={() => setManage(null)} title="Task details">
          <Card style={{ padding: 16, gap: 14, marginBottom: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBox bg={taskTypes[manage.type]?.bg ?? colors.yellow} size={48}>
                {(() => {
                  const Icon = taskIcons[manage.type];
                  return Icon ? <Icon size={22} color={taskTypes[manage.type]?.ink ?? colors.ink} /> : null;
                })()}
              </IconBox>
              <View style={{ flex: 1, gap: 2 }}>
                <T w="black" size={18}>
                  {manage.title}
                </T>
                <T w="bold" size={14} color={colors.mute}>
                  {taskTypes[manage.type]?.label ?? manage.type} · +{manage.xp ?? taskTypes[manage.type]?.xp ?? 10} XP
                </T>
              </View>
              <StatusPill
                label={manage.completed_at ? 'Done' : manage.can_complete === false ? 'Not due' : 'Pending'}
                ok={!!manage.completed_at}
              />
            </View>
            <View style={{ height: 1, backgroundColor: colors.border }} />
            <View style={{ gap: 10 }}>
              {[
                ['Pet', manage.pet_name ?? 'Unknown pet'],
                ['Scheduled for', `${formatDate(manage.due_at)} · ${formatTime(manage.due_at)}`],
                ['Assigned to', manage.assignee?.name ?? 'Anyone in household'],
                manage.completed_at
                  ? ['Completed', `${formatDate(manage.completed_at)} · ${formatTime(manage.completed_at)}${manage.completed_by?.name ? ` by ${manage.completed_by.name}` : ''}`]
                  : null,
              ]
                .filter(Boolean)
                .map(([label, value]) => (
                  <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <T w="bold" size={14} color={colors.mute}>
                      {label}
                    </T>
                    <T w="extra" size={14} style={{ flexShrink: 1, textAlign: 'right' }}>
                      {value}
                    </T>
                  </View>
                ))}
            </View>
          </Card>
          {!manage.completed_at && manage.can_complete !== false ? (
            <PrimaryButton
              title="Mark as done"
              color={colors.sageDark}
              style={{ marginBottom: 10 }}
              onPress={() => {
                const target = manage;
                setManage(null);
                onComplete(target);
              }}
            />
          ) : null}
          <PrimaryButton
            title="Edit task"
            onPress={() => {
              setEditTask(manage);
              setManage(null);
            }}
          />
          <PrimaryButton
            title="Delete task"
            small
            color={colors.red}
            loading={deletingTask}
            disabled={deletingTask}
            style={{ marginTop: 10 }}
            onPress={async () => {
              if (deletingTask) return;
              const ok = await confirmDialog({ title: `Delete "${manage.title}"?`, message: 'This cannot be undone.', confirmText: 'Delete', destructive: true });
              if (!ok) return;
              setDeletingTask(true);
              try {
                await taskApi.remove(manage.id);
                await refreshData(qc);
                setManage(null);
              } catch (e) {
                notify('Could not delete task', errorMessage(e), 'error');
              } finally {
                setDeletingTask(false);
              }
            }}
          />
          <PrimaryButton
            title="Delete task + repeats"
            small
            color={colors.red}
            loading={deletingTask}
            disabled={deletingTask}
            style={{ marginTop: 8 }}
            onPress={async () => {
              if (deletingTask) return;
              const ok = await confirmDialog({
                title: `Delete "${manage.title}" and its repeats?`,
                message: 'All uncompleted repeats of this task will be removed. This cannot be undone.',
                confirmText: 'Delete all',
                destructive: true,
              });
              if (!ok) return;
              setDeletingTask(true);
              try {
                const res = await taskApi.removeSeries(manage.id);
                await refreshData(qc);
                setManage(null);
                notify('Deleted', res?.deleted > 1 ? `${res.deleted} tasks removed.` : 'Task removed.', 'success');
              } catch (e) {
                notify('Could not delete task', errorMessage(e), 'error');
              } finally {
                setDeletingTask(false);
              }
            }}
          />
        </BottomSheet>
      ) : null}
    </SafeAreaView>
  );
}
