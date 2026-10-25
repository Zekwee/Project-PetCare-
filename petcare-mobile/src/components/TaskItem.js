import { Check, Droplets, FileText, MoreHorizontal, Pill, Scissors, Sparkles, Utensils } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { colors, taskTypes } from '../theme';
import { formatTime } from '../utils/format';
import { Card, IconBox, T } from './ui';

export const taskIcons = { feeding: Utensils, water: Droplets, medication: Pill, grooming: Scissors, cleaning: Sparkles, records: FileText };

export const taskSubtitle = (task) => {
  if (task.completed_at) {
    return [task.pet_name, `Done${task.completed_by ? ` by ${task.completed_by.name}` : ''}`].filter(Boolean).join(' · ');
  }
  const parts = [task.pet_name, task.assignee ? `for ${task.assignee.name}` : null].filter(Boolean);
  const base = parts.join(' · ');
  return task.auto_remind ? `${base}${base ? ' · ' : ''}⏰ hourly reminder` : base;
};

export default function TaskItem({ task, next, onComplete, onManage, busy }) {
  const done = !!task.completed_at;
  const Icon = taskIcons[task.type] ?? FileText;
  const dot = done ? colors.sageDark : next ? colors.orange : '#D6CEC2';
  const blocked = !done && task.can_complete === false;
  const status = done ? ['Done', colors.pill.okBg, colors.pill.okFg] : blocked ? ['Not due', colors.track, colors.mute] : next ? ['Next', colors.pill.warnBg, colors.pill.warnFg] : ['Later', colors.track, colors.mute];
  const xp = task.xp ?? taskTypes[task.type]?.xp ?? 10;

  return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14, alignItems: 'center' }}>
      <View style={{ width: 64, alignItems: 'flex-start', gap: 2 }}>
        <T w="bold" size={13} color={colors.mute}>
          {formatTime(task.due_at)}
        </T>
        <View style={{ backgroundColor: '#FDF0B8', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 }}>
          <T w="extra" size={10} color="#B7791F">
            +{xp} XP
          </T>
        </View>
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`${task.title}, ${done ? 'done' : blocked ? 'not due yet' : 'mark as done'}`}
        accessibilityState={{ checked: done, disabled: done || busy || blocked }}
        disabled={done || busy || blocked}
        onPress={() => onComplete?.(task)}
        hitSlop={8}
        style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: dot, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.cream }}>
        {done ? <Check size={14} color="#fff" strokeWidth={4} /> : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${task.title}${task.pet_name ? ` for ${task.pet_name}` : ''}. Tap for details`}
        disabled={!onManage}
        onPress={() => onManage?.(task)}
        style={{ flex: 1 }}>
        <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: done ? 0.75 : 1 }}>
          <IconBox bg={taskTypes[task.type]?.bg ?? colors.yellow} size={40}>
            <Icon size={20} color={colors.ink} />
          </IconBox>
          <View style={{ flex: 1 }}>
            <T w="extra" size={15} numberOfLines={1}>
              {task.title}
            </T>
            <T w="bold" size={13} color={colors.mute} numberOfLines={1}>
              {taskSubtitle(task)}
            </T>
          </View>
          {onManage ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Details for ${task.title}`} disabled={busy} onPress={() => onManage(task)} hitSlop={8} style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}>
              <MoreHorizontal size={18} color={colors.mute} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={done ? `${task.title} done` : `Mark ${task.title} as done`}
            accessibilityState={{ busy }}
            disabled={done || busy || blocked}
            onPress={() => onComplete?.(task)}
            hitSlop={10}
            style={{ backgroundColor: status[1], borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, opacity: blocked ? 0.7 : 1 }}>
            <T w="extra" size={12} color={status[2]}>
              {done || blocked ? status[0] : 'Mark done'}
            </T>
          </Pressable>
        </Card>
      </Pressable>
    </View>
  );
}
