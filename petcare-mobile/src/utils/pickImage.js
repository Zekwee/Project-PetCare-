import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Alert, Linking, Platform } from 'react-native';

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

/** Resizes and JPEG-compresses a picked asset before uploading it. */
export const optimizePhoto = async (asset) => {
  const { width, height } = asset;
  const image = ImageManipulator.manipulate(asset.uri);
  if (width && height && Math.max(width, height) > MAX_EDGE) {
    image.resize(width >= height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  const rendered = await image.renderAsync();
  const optimized = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.65 });

  return {
    ...asset,
    ...optimized,
    fileName: 'photo.jpg',
    mimeType: 'image/jpeg',
  };
};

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
