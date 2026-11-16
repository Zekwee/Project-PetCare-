import { CheckCircle2, History, MessageSquarePlus, Send } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { useAssistant } from '../context/AssistantContext';
import { navigate } from '../navigation/navigationRef';
import { colors, elevation, fonts, radius, shadow } from '../theme';
import { parseAssistantBlocks } from '../utils/assistantFormat';
import ChatHistoryPanel from './ChatHistoryPanel';
import { FadeIn, PressableScale, PrimaryButton, T } from './ui';

const SUGGESTIONS = [
  'How can I keep a regular feeding routine?',
  "What's on the schedule today?",
  "What should I keep in my pet's records?",
  'Remind us to feed a pet tonight at 6 PM',
];

function ConfirmCard({ action, onConfirm, onCancel, disabled }) {
  const resolved = action.resolved;
  return (
    <View style={[{ backgroundColor: colors.white, borderRadius: 20, padding: 14, marginTop: 8, borderWidth: 1, borderColor: colors.border }]}>
      <T w="extra" size={15}>
        {action.label}
      </T>
      {resolved ? (
        <T w="bold" size={13} color={colors.mute} style={{ marginTop: 6 }}>
          {resolved === 'approved' ? 'Confirmed' : 'Cancelled'}
        </T>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <PrimaryButton title="Confirm" small color={colors.sageDark} disabled={disabled} onPress={onConfirm} style={{ flex: 1 }} />
          <PrimaryButton title="Cancel" small color={colors.mute} disabled={disabled} onPress={onCancel} style={{ flex: 1 }} />
        </View>
      )}
    </View>
  );
}

function SuccessCard({ action }) {
  const screen = action.payload?.screen;
  const target = { schedule: 'Schedule', home: 'Home', pet: 'Home' }[screen];
  return (
    <View style={{ backgroundColor: colors.pill.okBg, borderRadius: 20, padding: 14, marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <CheckCircle2 size={22} color={colors.sageDark} />
      <T w="extra" size={15} color={colors.sageDark} style={{ flex: 1 }}>
        {action.label}
      </T>
      {target ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`View in ${target}`} onPress={() => navigate('Tabs', { screen: target, params: action.payload?.due_at ? { date: action.payload.due_at } : undefined })} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <T w="extra" size={14} color={colors.orangeDark}>
            View in {target}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

function FormattedMessage({ text, color }) {
  const blocks = parseAssistantBlocks(text);
  if (!blocks.length) {
    return (
      <T w="regular" size={15} color={color} selectable style={{ lineHeight: 22 }}>
        {text}
      </T>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      {blocks.map((block, bIdx) => {
        const isHeading = block.type === 'heading';
        const content = block.spans.map((span, sIdx) =>
          span.bold || isHeading ? (
            <T key={sIdx} w="extra" size={15} color={color}>
              {span.text}
            </T>
          ) : span.italic ? (
            <T key={sIdx} w="regular" size={15} color={color} style={{ fontStyle: 'italic' }}>
              {span.text}
            </T>
          ) : (
            span.text
          ),
        );

        if (block.type === 'bullet') {
          return (
            <View key={bIdx} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <T w="extra" size={15} color={color} style={{ lineHeight: 22, minWidth: block.marker === '•' ? 10 : 18 }}>
                {block.marker}
              </T>
              <T w="regular" size={15} color={color} selectable style={{ flex: 1, lineHeight: 22 }}>
                {content}
              </T>
            </View>
          );
        }

        return (
          <T key={bIdx} w={isHeading ? 'extra' : 'regular'} size={15} color={color} selectable style={{ lineHeight: 22 }}>
            {content}
          </T>
        );
      })}
    </View>
  );
}

function Bubble({ message, onResolve, busy }) {
  const mine = message.role === 'user';
  return (
    <FadeIn style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '88%', marginBottom: 12 }}>
      <View
        style={[
          { padding: 14, borderRadius: 24, backgroundColor: mine ? colors.orangeDark : colors.white },
          mine ? { borderTopRightRadius: 6 } : { borderTopLeftRadius: 6 },
          mine ? null : shadow(),
        ]}>
        {mine ? (
          <T w="regular" size={15} color={colors.onAccent} selectable style={{ lineHeight: 22 }}>
            {message.text}
          </T>
        ) : (
          <FormattedMessage text={message.text} color={colors.ink} />
        )}
      </View>
      {message.actions.map((action, i) =>
        action.type === 'confirm' ? (
          <ConfirmCard key={i} action={action} disabled={busy} onConfirm={() => onResolve(message.id, i, true)} onCancel={() => onResolve(message.id, i, false)} />
        ) : (
          <SuccessCard key={i} action={action} />
        ),
      )}
    </FadeIn>
  );
}

function ToolbarButton({ icon: Icon, label, onPress, disabled, on }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!on }}
      disabled={disabled}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: on ? colors.orangeDark : colors.white, opacity: disabled ? 0.45 : 1, borderWidth: on ? 0 : 1, borderColor: colors.border }}>
      <Icon size={16} color={on ? colors.onAccent : colors.ink} />
      <T w="extra" size={14} color={on ? colors.onAccent : colors.ink}>
        {label}
      </T>
    </PressableScale>
  );
}

export default function AssistantChat({ header, style, prefill }) {
  const { messages, loading, error, send, resolveConfirm, retry, reset, isEmpty } = useAssistant();
  const [text, setText] = useState('');
  const [view, setView] = useState('chat');
  const list = useRef(null);
  const [seenPrefill, setSeenPrefill] = useState(null);

  // Seed the composer once per consumed prefill (e.g. an Ask Paw AI recommendation)
  // — never auto-sent, and re-renders can't clobber the user's edits.
  if (!prefill && seenPrefill !== null) setSeenPrefill(null);
  if (prefill && prefill !== seenPrefill) {
    setSeenPrefill(prefill);
    setText(prefill);
    setView('chat');
  }

  useEffect(() => {
    const t = setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [messages.length, loading, error]);

  const submit = (value) => {
    if (loading || !value.trim()) return;
    send(value);
    setText('');
  };

  return (
    <KeyboardAvoidingView style={[{ flex: 1 }, style]} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 4 }}>
        <ToolbarButton
          icon={MessageSquarePlus}
          label="New chat"
          disabled={isEmpty && view === 'chat'}
          onPress={() => {
            reset();
            setView('chat');
          }}
        />
        <ToolbarButton icon={History} label="History" on={view === 'history'} onPress={() => setView((v) => (v === 'history' ? 'chat' : 'history'))} />
      </View>
      {view === 'history' ? (
        <ChatHistoryPanel onDone={() => setView('chat')} />
      ) : (
        <>
          <FlatList
            ref={list}
            data={messages}
            keyExtractor={(m) => m.id}
            ListHeaderComponent={header}
            contentContainerStyle={{ padding: 20, paddingBottom: 8 }}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => <Bubble message={item} onResolve={resolveConfirm} busy={loading} />}
            ListFooterComponent={
              <View>
                {loading ? (
                  <View accessibilityLabel="Paw is typing" style={{ alignSelf: 'flex-start', backgroundColor: colors.white, borderRadius: 24, padding: 14, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color={colors.orange} />
                    <T w="regular" size={14} color={colors.mute}>
                      Paw is thinking…
                    </T>
                  </View>
                ) : null}
                {error ? (
                  <View accessibilityRole="alert" style={{ backgroundColor: colors.redSoft, borderRadius: 20, padding: 14, gap: 8 }}>
                    <T w="bold" size={14} color={colors.redDark}>
                      {error}
                    </T>
                    <PrimaryButton title="Try again" small onPress={retry} style={{ alignSelf: 'flex-start' }} />
                  </View>
                ) : null}
              </View>
            }
          />
          <View style={{ marginHorizontal: 20, backgroundColor: colors.white, borderRadius: 24, paddingVertical: 6, paddingHorizontal: 6, ...elevation() }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 10, paddingVertical: 6 }} keyboardShouldPersistTaps="handled">
              {SUGGESTIONS.map((s) => (
                <PressableScale
                  key={s}
                  accessibilityRole="button"
                  onPress={() => submit(s)}
                  disabled={loading}
                  style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.cream, borderWidth: 1, borderColor: colors.border, opacity: loading ? 0.6 : 1 }}>
                  <T w="extra" size={14} color={colors.ink}>
                    {s}
                  </T>
                </PressableScale>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10 }}>
              <TextInput
                accessibilityLabel="Message Paw"
                value={text}
                onChangeText={setText}
                placeholder="Ask Paw anything..."
                placeholderTextColor={colors.mute}
                maxLength={1000}
                returnKeyType="send"
                onSubmitEditing={() => submit(text)}
                style={{ flex: 1, minHeight: 44, fontFamily: fonts.regular, fontSize: 15, color: colors.ink }}
              />
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Send message"
                disabled={!text.trim() || loading}
                onPress={() => submit(text)}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', opacity: !text.trim() || loading ? 0.5 : 1 }}>
                <Send size={18} color={colors.onAccent} />
              </PressableScale>
            </View>
          </View>
          <T w="regular" size={13} color={colors.mute} style={{ textAlign: 'center', marginTop: 8, marginBottom: 4, paddingHorizontal: 20 }}>
            General tips only. Not a substitute for your veterinarian.
          </T>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
