import * as ImagePicker from 'expo-image-picker';
import { Alert, ImageEditor, Linking, Platform } from 'react-native';

import { notify } from './dialog';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic'];

const permissionDenied = (what) => {
  if (Platform.OS === 'web') {
    notify(`${what} access is off`, `Allow ${what.toLowerCase()} access in your browser settings to use this.`, 'error');
    return;
  }
  Alert.alert(`${what} access is off`, `Allow ${what.toLowerCase()} access in Settings to use this.`, [
    { text: 'Not now', style: 'cancel' },
    { text: 'Open Settings', onPress: () => Linking.openSettings() },
  ]);
};

/** Returns an image asset, or null if cancelled/denied/invalid. Shows its own alerts. */
export async function pickImage(source, options = {}) {
  const camera = source === 'camera';
  const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    permissionDenied(camera ? 'Camera' : 'Photo library');
    return null;
  }

  const launch = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const result = await launch({ mediaTypes: ['images'], quality: 0.6, ...options });
  if (result.canceled) return null;

  const multi = !!options.allowsMultipleSelection;
  const assets = multi ? result.assets : [result.assets[0]];
  const valid = assets.filter(
    (a) => !(a.fileSize && a.fileSize > MAX_BYTES) && !(a.mimeType && !ALLOWED.includes(a.mimeType.toLowerCase())),
  );
  if (valid.length !== assets.length) {
    notify('Some images were skipped', 'Only JPG, PNG, WEBP or HEIC under 10 MB.', 'error');
  }
  if (!valid.length) return null;
  return multi ? valid : valid[0];
}

const MAX_EDGE = 1600;

/** Downscales a picked asset to <=1600px on its long edge so uploads stay small.
 *  Falls back to the original asset on web or if resizing fails. */
export const optimizePhoto = (asset) =>
  new Promise((resolve) => {
    const { width: w, height: h } = asset;
    if (Platform.OS === 'web' || !ImageEditor?.cropImage || !w || !h || Math.max(w, h) <= MAX_EDGE) {
      resolve(asset);
      return;
    }
    const scale = MAX_EDGE / Math.max(w, h);
    ImageEditor.cropImage(
      asset.uri,
      {
        offset: { x: 0, y: 0 },
        size: { width: w, height: h },
        displaySize: { width: Math.round(w * scale), height: Math.round(h * scale) },
      },
      (uri) => resolve({ ...asset, uri }),
      () => resolve(asset),
    );
  });

export const chooseImageSource = (onChoose, title = 'Add a photo') => {
  if (Platform.OS === 'web') {
    onChoose('library');
    return;
  }
  Alert.alert(title, undefined, [
    { text: 'Take photo', onPress: () => onChoose('camera') },
    { text: 'Choose from library', onPress: () => onChoose('library') },
    { text: 'Cancel', style: 'cancel' },
  ]);
};
