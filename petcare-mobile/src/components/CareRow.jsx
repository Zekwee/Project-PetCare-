import { FileText, Utensils } from 'lucide-react-native';
import { View } from 'react-native';

import { colors, taskTypes } from '../theme';
import { recentSubtitle, statusInfo } from '../utils/care';
import { formatShortDate, formatTime } from '../utils/format';
import { taskIcons } from './TaskItem';
import { Card, IconBox, PressableScale, StatusPill, T } from './ui';

const whenText = (iso, group) => (group === 'today' ? formatTime(iso) : `${formatShortDate(iso)}, ${formatTime(iso)}`);

const pillBlock = { alignSelf: 'stretch', alignItems: 'center' };

function RowShell({ icon: Icon = FileText, bg, ink, title, subtitle, right, onPress, label }) {
  return (
    <PressableScale accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label} disabled={!onPress} onPress={onPress}>
      <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBox bg={bg} size={44}>
          <Icon size={20} color={ink ?? colors.ink} />
        </IconBox>
        <View style={{ flex: 1 }}>
          <T w="extra" size={15} numberOfLines={2}>
            {title}
          </T>
          {subtitle ? (
            <T w="regular" size={13} color={colors.mute} numberOfLines={1}>
              {subtitle}
            </T>
          ) : null}
        </View>
        {right}
      </Card>
    </PressableScale>
  );
}

/** An open task in Upcoming Care: pet, care type, due time and status, with an optional Mark done. */
export function UpcomingRow({ item, onPress, onComplete, busy }) {
  const overdue = item.group === 'overdue';
  const typeLabel = taskTypes[item.type]?.label ?? item.type;
  const subtitle = [item.pet_name, typeLabel, item.assignee ? `for ${item.assignee.name}` : null].filter(Boolean).join(' · ');
  return (
    <RowShell
      icon={taskIcons[item.type]}
      bg={taskTypes[item.type]?.bg ?? colors.yellow}
      ink={taskTypes[item.type]?.ink}
      title={item.title}
      subtitle={subtitle}
      onPress={onPress}
      label={`${item.title}, ${item.pet_name ?? ''}, ${overdue ? 'overdue' : 'due'} ${whenText(item.due_at, item.group)}`}
      right={
        <View style={{ minWidth: 104, alignItems: 'stretch', gap: 6 }}>
          <T w="extra" size={13} color={overdue ? colors.pill.warnFg : colors.ink} style={{ textAlign: 'right' }} numberOfLines={1}>
            {whenText(item.due_at, item.group)}
          </T>
          {overdue ? <StatusPill label="Overdue" ok={false} style={pillBlock} /> : null}
          {onComplete && item.can_complete ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Mark ${item.title} as done`}
              disabled={busy}
              hitSlop={8}
              onPress={() => onComplete(item)}
              style={{ backgroundColor: colors.pill.warnBg, borderRadius: 999, paddingVertical: 4, alignItems: 'center', opacity: busy ? 0.6 : 1 }}>
              <T w="extra" size={13} color={colors.pill.warnFg}>
                Mark done
              </T>
            </PressableScale>
          ) : null}
        </View>
      }
    />
  );
}

/** A finished (or missed) item in Recent Care. */
export function RecentRow({ item, onPress }) {
  const status = statusInfo(item.status);
  const feeding = item.kind === 'feeding';
  const title = feeding ? `Fed ${item.pet_name ?? 'your pet'}` : item.title;
  return (
    <RowShell
      icon={feeding ? Utensils : taskIcons[item.type]}
      bg={taskTypes[item.type]?.bg ?? colors.yellow}
      ink={taskTypes[item.type]?.ink}
      title={title}
      subtitle={recentSubtitle(item)}
      onPress={onPress}
      label={`${title}, ${status.label}, ${whenText(item.at)}`}
      right={
        <View style={{ minWidth: 96, alignItems: 'stretch', gap: 6 }}>
          <T w="extra" size={13} style={{ textAlign: 'right' }} numberOfLines={1}>
            {whenText(item.at)}
          </T>
          <StatusPill label={status.label} ok={status.ok} style={pillBlock} />
        </View>
      }
    />
  );
}
