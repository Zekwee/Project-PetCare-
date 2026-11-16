import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { useAuth } from '../context/AuthContext';
import { errorMessage, fieldErrors, filePart } from '../services/api';
import { chooseImageSource, optimizePhoto, pickImage } from '../utils/pickImage';
import { colors } from '../theme';
import BottomSheet from './BottomSheet';
import { Field, PrimaryButton, T } from './ui';

const AVATARS = ['😀', '😊', '😎', '🤗', '🥰', '😺', '🐶', '🐱', '🦊', '🐼', '🦁', '🐨', '🐸', '🐰', '🐻', '🦄'];

const Label = ({ children }) => (
  <T w="extra" size={13} color={colors.mute} style={{ marginBottom: 6 }}>
    {children}
  </T>
);

function ProfileForm({ onClose }) {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({ name: user?.name ?? '', email: user?.email ?? '', avatar: user?.avatar ?? '🙂' });
  const [passwords, setPasswords] = useState({ current_password: '', password: '' });
  const [photo, setPhoto] = useState(null);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const setPw = (key) => (value) => setPasswords((f) => ({ ...f, [key]: value }));
  const photoUri = photo?.uri ?? (removePhoto ? null : user?.avatar_photo_url);

  const pick = () =>
    chooseImageSource(async (source) => {
      const asset = await pickImage(source, { allowsEditing: true, aspect: [1, 1] });
      if (asset) {
        setPhoto(asset);
        setRemovePhoto(false);
      }
    }, 'Profile photo');

  const save = async () => {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const body = new FormData();
      body.append('name', form.name.trim());
      body.append('email', form.email.trim());
      body.append('avatar', form.avatar);
      if (passwords.password) {
        body.append('password', passwords.password);
        body.append('current_password', passwords.current_password);
      }
      if (photo) body.append('photo', await filePart(await optimizePhoto(photo), 'avatar.jpg'));
      if (removePhoto) body.append('remove_photo', '1');
      await updateProfile(body);
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible onClose={onClose} title="Edit profile">
      <Label>Profile photo</Label>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose profile photo" onPress={pick} style={({ pressed }) => ({ alignSelf: 'center', marginBottom: 8, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.peach, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {photoUri && failedPreviewUrl !== photoUri ? (
            <Image source={{ uri: photoUri }} onError={() => setFailedPreviewUrl(photoUri)} style={{ width: 96, height: 96 }} />
          ) : (
            <T size={44}>{form.avatar}</T>
          )}
        </View>
        <View style={{ position: 'absolute', right: -2, bottom: -2, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' }}>
          <Camera size={16} color={colors.onAccent} />
        </View>
      </Pressable>
      {errors.photo?.[0] ? (
        <T w="bold" size={13} color={colors.red} style={{ textAlign: 'center', marginBottom: 8 }}>
          {errors.photo[0]}
        </T>
      ) : null}
      {photoUri ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setPhoto(null);
            setRemovePhoto(true);
          }}
          style={({ pressed }) => ({ alignSelf: 'center', marginBottom: 10, minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <T w="extra" size={14} color={colors.mute}>
            Remove photo, use emoji
          </T>
        </Pressable>
      ) : null}
      <Label>Avatar (used when no photo)</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginBottom: 14, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
        {AVATARS.map((a) => (
          <Pressable
            key={a}
            accessibilityRole="button"
            accessibilityLabel={`Avatar ${a}`}
            onPress={() => set('avatar')(a)}
            style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: form.avatar === a ? colors.peach : colors.white, borderWidth: 2, borderColor: form.avatar === a ? colors.orange : colors.border, opacity: pressed ? 0.6 : 1 })}>
            <T size={26}>{a}</T>
          </Pressable>
        ))}
      </ScrollView>
      <Field label="Name" value={form.name} onChangeText={set('name')} placeholder="Your name" autoComplete="name" maxLength={255} error={errors.name?.[0]} />
      <Field label="Email" value={form.email} onChangeText={set('email')} placeholder="you@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address" maxLength={255} error={errors.email?.[0]} />
      {form.email.trim() && form.email.trim() !== user?.email ? (
        <T w="regular" size={12} color={colors.mute} style={{ marginTop: -6, marginBottom: 10 }}>
          Changing this sends a new verification code — verify it before signing back in.
        </T>
      ) : null}
      <Field label="New password (optional)" value={passwords.password} onChangeText={setPw('password')} placeholder="At least 8 characters" secureTextEntry autoComplete="new-password" error={errors.password?.[0]} />
      {passwords.password ? <Field label="Current password" value={passwords.current_password} onChangeText={setPw('current_password')} secureTextEntry autoComplete="current-password" error={errors.current_password?.[0]} /> : null}
      {error && !Object.keys(errors).length ? (
        <T w="bold" size={13} color={colors.red} style={{ marginBottom: 8 }}>
          {error}
        </T>
      ) : null}
      <PrimaryButton title="Save changes" loading={busy} disabled={!form.name.trim() || !form.email.trim()} onPress={save} />
    </BottomSheet>
  );
}

export default function EditProfileSheet({ visible, ...props }) {
  return visible ? <ProfileForm {...props} /> : null;
}
