import { Linking, View } from 'react-native';

import { colors } from '../theme';
import { notify } from '../utils/dialog';
import { policies } from '../utils/policies';
import { PrimaryButton, T } from './ui';

export const SUPPORT_EMAIL = 'arguelesterron16@gmail.com';
export const INFO_TITLES = { privacy: 'Privacy Policy', terms: 'Terms of Service', support: 'Help & Support', feedback: 'Feedback' };

export default function SettingsInfo({ page, onBack, backLabel = 'Back to settings' }) {
  const sendFeedback = async () => {
    const subject = encodeURIComponent('PetCare+ feedback');
    const body = encodeURIComponent('What happened or what would you like improved?\n\nSteps to reproduce (if a problem):\n\nPlease do not include passwords, verification codes, or medical documents.');
    try {
      await Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`);
    } catch {
      notify('Could not open email', `Use your email app to send feedback to ${SUPPORT_EMAIL}.`, 'error');
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <PrimaryButton title={backLabel} small color={colors.mute} onPress={onBack} />
      {policies[page] ? policies[page].blocks.map((block, index) => (
        <T key={index} w={block.heading ? 'extra' : 'regular'} size={block.heading ? 16 : 14} style={{ lineHeight: 22, marginTop: block.heading ? 8 : 0 }}>
          {block.text}
        </T>
      )) : page === 'support' ? (
        <>
          <T w="extra" size={20}>Coming soon</T>
          <T w="regular" size={14} color={colors.mute} style={{ lineHeight: 22 }}>Our dedicated Help &amp; Support website is being prepared. For suggestions or app problems, use Feedback in Settings.</T>
        </>
      ) : (
        <>
          <T w="regular" size={14} style={{ lineHeight: 22 }}>Share a suggestion or report a problem. Your email app will open a draft; you can review it before sending.</T>
          <T w="regular" size={14} selectable>{SUPPORT_EMAIL}</T>
          <PrimaryButton title="Write feedback email" onPress={sendFeedback} />
        </>
      )}
    </View>
  );
}
