import { X } from 'lucide-react-native';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../theme';
import { T } from './ui';

export default function BottomSheet({ visible, onClose, title, children, scroll = true, height }) {
  const insets = useSafeAreaInsets();
  const Body = scroll ? ScrollView : View;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.cream,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16),
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
            maxHeight: '88%',
            ...(height ? { height } : null),
          }}>
          <View style={{ width: 40, height: 6, borderRadius: 3, backgroundColor: '#DDD5C8', alignSelf: 'center', marginBottom: 8 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, minHeight: 44 }}>
            <T w="black" size={22} style={{ flex: 1 }}>
              {title}
            </T>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <X size={22} color={colors.mute} />
            </Pressable>
          </View>
          <Body style={scroll ? undefined : { flex: 1 }} contentContainerStyle={scroll ? { padding: 20, paddingTop: 8 } : undefined} keyboardShouldPersistTaps="handled">
            {scroll ? children : <View style={{ flex: 1 }}>{children}</View>}
          </Body>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
