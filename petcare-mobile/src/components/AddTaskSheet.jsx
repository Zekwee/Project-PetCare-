import { useQueryClient } from '@tanstack/react-query';
import { PawPrint, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { refreshData, useMembers, usePets } from '../hooks/useApi';
import { errorMessage, fieldErrors, taskApi } from '../services/api';
import { colors, memberTint, taskTypes, themedStyles } from '../theme';
import { splitScheduleWarnings } from '../utils/care';
import { confirmDialog, notify } from '../utils/dialog';
import { parseTime12, shortDay } from '../utils/format';
import { resolvePetTypeKey } from '../utils/petType';
import BottomSheet from './BottomSheet';
import { PetTypeIcon } from './PetGlyphs';
import { taskIcons } from './TaskItem';
import { Chip, EmptyState, Field, PressableScale, PrimaryButton, T } from './ui';

const Row = ({ children }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginBottom: 20, flexGrow: 0 }}>
    {children}
  </ScrollView>
);

const Label = ({ children }) => (
  <T w="extra" size={13} color={colors.mute} style={{ marginBottom: 6 }}>
    {children}
  </T>
);

const defaultSchedule = (date, task) => {
  if (task) {
    const due = new Date(task.due_at);
    const h = due.getHours();
    const m = due.getMinutes();
    const day = new Date(due);
    day.setHours(0, 0, 0, 0);
    return { day, time: `${h % 12 || 12}:${String(m).padStart(2, '0')}`, meridiem: h >= 12 ? 'PM' : 'AM' };
  }
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const baseDay = new Date(date ?? now);
  baseDay.setHours(0, 0, 0, 0);
  const day = baseDay < today ? new Date(today) : baseDay;
  if (day.getTime() === today.getTime()) {
    const slot = new Date(now.getTime() + 30 * 60_000);
    slot.setMinutes(slot.getMinutes() < 30 ? 30 : 60, 0, 0);
    const slotDay = new Date(slot);
    slotDay.setHours(0, 0, 0, 0);
    const h = slot.getHours();
    const m = slot.getMinutes();
    return { day: slotDay, time: `${h % 12 || 12}:${String(m).padStart(2, '0')}`, meridiem: h >= 12 ? 'PM' : 'AM' };
  }
  return { day, time: '6:00', meridiem: 'PM' };
};

function TaskForm({ onClose, date, defaultPetId, defaultType, defaultTitle, task }) {
  const editing = !!task;
  const qc = useQueryClient();
  const pets = usePets();
  const members = useMembers();
  const [openedAt] = useState(() => Date.now());
  const [initial] = useState(() => defaultSchedule(date, task));
  const [petId, setPetId] = useState(defaultPetId ?? task?.pet_id ?? null);
  const [type, setType] = useState(task?.type ?? defaultType ?? 'feeding');
  const [title, setTitle] = useState(task?.title ?? defaultTitle ?? '');
  const [customName, setCustomName] = useState(
    () => !!defaultTitle || !!(task?.title && task.title !== taskTypes[task.type]?.label),
  );
  const [time, setTime] = useState(initial.time);
  const [meridiem, setMeridiem] = useState(initial.meridiem);
  const [day, setDay] = useState(initial.day);
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return d;
  });
  if (editing && !days.some((d) => d.toDateString() === day.toDateString())) days.unshift(day);
  const [assignee, setAssignee] = useState(task?.assignee?.id ?? null);
  const [repeat, setRepeat] = useState('once');
  const [repeatDays, setRepeatDays] = useState(() => [initial.day.getDay()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const REPEATS = [
  ['once', 'Once'],
  ['daily', 'Daily'],
  ['twice', 'Twice a week'],
  ['weekdays', 'Mon–Fri'],
  ['custom', 'Custom'],
];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const ALL = 'all';
  const selectedPet = petId ?? pets.data?.[0]?.id;
  const selectedPets = selectedPet === ALL ? (pets.data ?? []).map((p) => p.id) : [selectedPet];
  const parsed = parseTime12(time, meridiem);
  const dueDate = parsed
    ? (() => {
        const d = new Date(day);
        d.setHours(parsed.h, parsed.min, 0, 0);
        return d;
      })()
    : null;
  const unchangedTime = editing && dueDate && dueDate.getTime() === new Date(task.due_at).getTime();
  const isPastTime = !!dueDate && !unchangedTime && dueDate.getTime() < openedAt - 60_000;
  const timeError = time && !parsed ? 'Use h:mm, e.g. 6:30' : isPastTime ? 'That time already passed today — pick a later time or tomorrow' : undefined;
  const effectiveTitle = title.trim() || taskTypes[type]?.label || 'Task';
  const canSave = !!selectedPet && parsed && !isPastTime && (repeat !== 'custom' || repeatDays.length > 0);

  const save = async () => {
    const due = new Date(day);
    due.setHours(parsed.h, parsed.min, 0, 0);
    if (!unchangedTime && due.getTime() < Date.now() - 60_000) {
      setError('That time has already passed today. Pick a later time or tomorrow.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const base = { type, title: effectiveTitle, due_at: due.toISOString(), assigned_user_id: assignee };
      const repeatFields = { repeat, repeat_days: repeat === 'custom' ? repeatDays : undefined };
      const mergeSavedTasks = (createdList) => {
        const valid = createdList.map((r) => r?.data ?? r).filter((t) => t && t.id);
        if (!valid.length) return;
        qc.setQueriesData({ queryKey: ['tasks'] }, (old) => {
          if (!Array.isArray(old)) return old;
          if (editing) {
            return old.map((t) => (t.id === valid[0].id ? valid[0] : t));
          }
          const existingIds = new Set(old.map((t) => t.id));
          const added = valid.filter((t) => !existingIds.has(t.id));
          return [...old, ...added].sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
        });
      };

      if (editing || selectedPets.length === 1) {
        const targetPetId = editing ? selectedPet : selectedPets[0];
        const submitOnce = (acknowledge_warnings) =>
          editing
            ? taskApi.update(task.id, { ...base, pet_id: targetPetId, acknowledge_warnings })
            : taskApi.create({ ...base, ...repeatFields, pet_id: targetPetId, acknowledge_warnings });

        let res;
        try {
          res = await submitOnce(false);
        } catch (err) {
          const data = err?.response?.data;
          if (err?.response?.status === 409 && data?.code === 'schedule_warning') {
            const review = splitScheduleWarnings([{ warnings: data.warnings ?? [], count: 1, duplicates: 0 }]);
            const proceed = await confirmDialog({
              title: 'Check this schedule',
              message: review.warnings.join('\n\n') || data.message,
              confirmText: 'Save anyway',
              cancelText: 'Change it',
            });
            if (!proceed) return;
            res = await submitOnce(true);
          } else {
            throw err;
          }
        }
        mergeSavedTasks([res]);
        refreshData(qc);
        onClose();
        const review = splitScheduleWarnings([{ warnings: res?.warnings ?? [], count: res?.created_count ?? 1, duplicates: res?.skipped_duplicates ?? 0 }]);
        const notes = [...review.tips, review.duplicates ? `${review.duplicates} already-scheduled ${review.duplicates === 1 ? 'task was' : 'tasks were'} skipped.` : null].filter(Boolean);
        if (notes.length) notify('Care tips', notes.join('\n\n'));
        return;
      }

      const checks = await Promise.all(selectedPets.map((id) => taskApi.check({ ...base, ...repeatFields, pet_id: id })));
      const review = splitScheduleWarnings(checks);
      if (review.savable === 0) {
        setError('That task is already scheduled.');
        return;
      }
      if (review.warnings.length) {
        const proceed = await confirmDialog({
          title: 'Check this schedule',
          message: review.warnings.join('\n\n'),
          confirmText: 'Save anyway',
          cancelText: 'Change it',
        });
        if (!proceed) return;
      }
      const acknowledge_warnings = review.warnings.length > 0;
      const created = await Promise.all(selectedPets.map((id) => taskApi.create({ ...base, ...repeatFields, pet_id: id, acknowledge_warnings })));
      mergeSavedTasks(created);
      refreshData(qc);
      onClose();
      const notes = [...review.tips, review.duplicates ? `${review.duplicates} already-scheduled ${review.duplicates === 1 ? 'task was' : 'tasks were'} skipped.` : null].filter(Boolean);
      if (notes.length) notify('Care tips', notes.join('\n\n'));
    } catch (e) {
      const errs = fieldErrors(e);
      setError(errs.pet_id?.[0] ?? errs.due_at?.[0] ?? errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {pets.data?.length === 0 ? (
        <EmptyState title="Add a pet first" message="Tasks belong to a pet in your household." />
      ) : (
        <>
          <Label>Pet</Label>
          <Row>
            {!editing && (pets.data?.length ?? 0) > 1 ? <Chip icon={<PawPrint size={15} color={selectedPet === ALL ? colors.onAccent : colors.mute} />} label="All pets" on={selectedPet === ALL} onPress={() => setPetId(ALL)} /> : null}
            {pets.data?.map((p) => (
              <Chip
                key={p.id}
                icon={<PetTypeIcon typeKey={resolvePetTypeKey(p)} size={15} color={selectedPet === p.id ? colors.onAccent : colors.mute} />}
                label={p.name}
                on={selectedPet === p.id}
                onPress={() => setPetId(p.id)}
              />
            ))}
          </Row>
          <Label>Type · earn +{taskTypes[type]?.xp ?? 10} XP</Label>
          <View style={styles.typeGrid}>
            {Object.entries(taskTypes).map(([key, t]) => {
              const Icon = taskIcons[key];
              const on = type === key;
              return (
                <PressableScale
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${t.label} task type`}
                  onPress={() => setType(key)}
                  style={[styles.typeTile, on && { borderColor: colors.sageDark, backgroundColor: colors.neutral }]}>
                  <View style={[styles.typeIconWrap, { backgroundColor: t.bg }]}>
                    {Icon ? <Icon size={17} color={colors.ink} /> : null}
                  </View>
                  <T w="extra" size={13}>
                    {t.label}
                  </T>
                  <T w="bold" size={10} color={colors.mute}>
                    +{t.xp} XP
                  </T>
                </PressableScale>
              );
            })}
          </View>
          {customName ? (
            <Field label="Task name (optional)" value={title} onChangeText={setTitle} maxLength={150} placeholder={`e.g. Give Browny his vitamins`} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a custom task name"
              onPress={() => setCustomName(true)}
              style={({ pressed }) => [styles.customNameBtn, pressed && { opacity: 0.6 }]}>
              <Plus size={15} color={colors.sageDark} strokeWidth={2.6} />
              <T w="extra" size={13} color={colors.sageDark}>
                Name this task (optional)
              </T>
            </Pressable>
          )}
          <Label>{repeat === 'once' ? 'Date' : 'Start date'}</Label>
          <Row>
            {days.map((d) => (
              <Chip key={d.toISOString()} label={shortDay(d)} on={d.toDateString() === day.toDateString()} onPress={() => setDay(d)} color={colors.sageDark} />
            ))}
          </Row>
          <Label>Time</Label>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Field value={time} onChangeText={setTime} placeholder="6:30" keyboardType="numbers-and-punctuation" error={timeError} />
            </View>
            {['AM', 'PM'].map((m) => (
              <Chip key={m} label={m} on={meridiem === m} onPress={() => setMeridiem(m)} color={colors.sageDark} />
            ))}
          </View>
          {editing ? null : (
            <>
              <Label>Repeat</Label>
              <Row>
                {REPEATS.map(([key, label]) => (
                  <Chip key={key} label={label} on={repeat === key} onPress={() => setRepeat(key)} color={colors.sageDark} />
                ))}
              </Row>
              {repeat === 'custom' ? (
                <>
                  <Label>On these days</Label>
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 14 }}>
                    {WEEKDAYS.map((d, i) => (
                      <Chip
                        key={i}
                        label={d}
                        on={repeatDays.includes(i)}
                        color={colors.sageDark}
                        onPress={() => setRepeatDays((days) => (days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort()))}
                      />
                    ))}
                  </View>
                </>
              ) : null}
            </>
          )}
          <Label>Assign to (optional)</Label>
          <Row>
            <Chip label="Anyone" on={assignee === null} onPress={() => setAssignee(null)} color={colors.sageDark} />
            {members.data?.map((m) => (
              <Chip key={m.id} label={`${m.avatar} ${m.name}`} on={assignee === m.id} onPress={() => setAssignee(m.id)} color={memberTint(m.id).tint} ink={memberTint(m.id).ink} />
            ))}
          </Row>
          {error ? (
            <T w="bold" size={13} color={colors.red} style={{ marginBottom: 8 }}>
              {error}
            </T>
          ) : null}
          <View>
            <PrimaryButton title={editing ? 'Save changes' : 'Save task'} loading={busy} disabled={!canSave} onPress={save} />
          </View>
        </>
      )}
    </>
  );
}

export default function AddTaskSheet({ visible, onClose, ...props }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={props.task ? 'Edit task' : 'Add task'}>
      <TaskForm onClose={onClose} {...props} />
    </BottomSheet>
  );
}

const styles = themedStyles(() => ({
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  typeTile: {
    width: '31%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  typeIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  customNameBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.sage,
    marginBottom: 14,
  },
}));
