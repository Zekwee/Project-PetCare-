import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { prefsApi, unregisterDeviceToken } from './api';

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

// Cached after registration so logout can unregister without a permission prompt.
let registeredToken = null;

const fetchExpoToken = async () => {
  if (!Notifications || !Device.isDevice) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data;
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

    const token = await fetchExpoToken();
    if (!token) return 'unsupported';
    registeredToken = token;
    await prefsApi.registerDevice({ token, platform: Platform.OS });
    return 'granted';
  } catch (e) {
    onError?.(e);
    return 'error';
  }
};

/** Best-effort server-side push unbinding on logout. Never throws. */
export const unregisterForPush = async () => {
  try {
    const token = registeredToken ?? (await fetchExpoToken());
    if (!token) return;
    await unregisterDeviceToken(token);
    registeredToken = null;
  } catch {
    // push cleanup is best-effort; sign-out must not fail on it
  }
};
