import { MessageCircle, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';

import { useAssistant } from '../context/AssistantContext';
import { useConversations } from '../hooks/useApi';
import { errorMessage } from '../services/api';
import { colors } from '../theme';
import { formatShortDate, formatTime } from '../utils/format';
import { Card, EmptyState, ErrorState, PressableScale, PrimaryButton, Skeleton, T } from './ui';

/** Lists past Paw sessions; opening one switches the chat to that session's own history. */
export default function ChatHistoryPanel({ onDone }) {
  const { openConversation, reset, activeId } = useAssistant();
  const history = useConversations();
  const [opening, setOpening] = useState(null);
  const [openError, setOpenError] = useState(null);

  const open = async (id) => {
    setOpening(id);
    setOpenError(null);
    try {
      await openConversation(id);
      onDone();
    } catch (e) {
      setOpenError(errorMessage(e, 'Could not open that chat. Please try again.'));
    } finally {
      setOpening(null);
    }
  };

  const startNew = () => {
    reset();
    onDone();
  };

  return (
    <FlatList
      data={history.data ?? []}
      keyExtractor={(c) => String(c.id)}
      contentContainerStyle={{ padding: 20, paddingBottom: 24, gap: 8 }}
      refreshControl={<RefreshControl refreshing={history.isRefetching} onRefresh={history.refetch} tintColor={colors.orange} colors={[colors.orange]} />}
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 4 }}>
          <PrimaryButton title="Start a new chat" small icon={<Plus size={16} color={colors.onAccent} strokeWidth={3} />} onPress={startNew} style={{ alignSelf: 'flex-start' }} />
          <T w="regular" size={13} color={colors.mute}>
            Each chat keeps its own conversation. Chats are kept for 30 days, then cleared automatically.
          </T>
          {openError ? (
            <T accessibilityRole="alert" w="bold" size={13} color={colors.red}>
              {openError}
            </T>
          ) : null}
        </View>
      }
      renderItem={({ item: c }) => {
        const current = c.id === activeId;
        return (
          <PressableScale accessibilityRole="button" accessibilityState={{ selected: current, busy: opening === c.id }} disabled={opening !== null} onPress={() => open(c.id)}>
            <Card style={{ padding: 14, borderWidth: current ? 2 : 0, borderColor: colors.orange }}>
              <T w="extra" size={15} numberOfLines={2}>
                {c.preview}
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <T w="regular" size={13} color={colors.mute} style={{ flex: 1 }}>
                  {formatShortDate(c.updated_at)} · {formatTime(c.updated_at)}
                </T>
                {opening === c.id ? <ActivityIndicator size="small" color={colors.orange} /> : null}
                {current ? (
                  <T w="extra" size={12} color={colors.orangeDark}>
                    Current chat
                  </T>
                ) : null}
              </View>
            </Card>
          </PressableScale>
        );
      }}
      ListEmptyComponent={
        history.isLoading ? (
          <View style={{ gap: 8 }}>
            <Skeleton height={64} radius={24} />
            <Skeleton height={64} radius={24} />
          </View>
        ) : history.isError ? (
          <ErrorState message={errorMessage(history.error)} onRetry={history.refetch} />
        ) : (
          <EmptyState icon={<MessageCircle size={34} color={colors.orangeDark} strokeWidth={1.8} />} title="No chats yet" message="Your past conversations with Paw will show up here." />
        )
      }
    />
  );
}
