import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { prefsApi } from './api';

// Remote push was removed from Expo Go on Android (SDK 53+). Importing
// expo-notifications there throws during module evaluation, so load it lazily.
export const isExpoGoAndroid = Platform.OS === 'android' && Constants.appOwnership === 'expo';

const Notifications = Platform.OS === 'web' || isExpoGoAndroid ? null : require('expo-notifications');

export const REMINDERS_CHANNEL = 'reminders-v2';
export const REMINDER_SOUND = 'hxh_gi_notification.mp3';

if (Notifications) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  if (Platform.OS === 'android') {
    // Channel sound/importance are immutable once created, so replace the
    // legacy silent 'default' channel rather than editing it in place.
    Notifications.deleteNotificationChannelAsync('default').catch(() => {});
    Notifications.deleteNotificationChannelAsync('reminders').catch(() => {});
    Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL, {
      name: 'PetCare+ reminders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: REMINDER_SOUND,
    }).catch(() => {});
  }
}

export const pushPermissionStatus = async () => {
  if (!Notifications) return 'unsupported';
  return (await Notifications.getPermissionsAsync()).status;
};

/** Schedules a local reminder-style notification in ~3s, same sound/channel as real push. */
export const sendTestNotification = async () => {
  if (!Notifications) return 'unsupported';
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'PetCare+ reminder',
        body: 'Test notification — your reminder sound is working.',
        sound: REMINDER_SOUND,
        ...(Platform.OS === 'android' ? { channelId: REMINDERS_CHANNEL } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3 },
    });
    return 'scheduled';
  } catch {
    return 'error';
  }
};

/** Returns 'granted' | 'denied' | 'unsupported' | 'error'. Never throws. onError gets the real error for debugging. */
export const registerForPush = async ({ ask = true, onError } = {}) => {
  if (!Notifications || !Device.isDevice) return 'unsupported';
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL, {
        name: 'PetCare+ reminders',
        importance: Notifications.AndroidImportance.HIGH,
        sound: REMINDER_SOUND,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return 'denied';

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return 'unsupported';
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await prefsApi.registerDevice({ token, platform: Platform.OS });
    return 'granted';
  } catch (e) {
    onError?.(e);
    return 'error';
  }
};
