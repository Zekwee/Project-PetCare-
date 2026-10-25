import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { PawPrint } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton, Field, T } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage, fieldErrors } from '../services/api';
import { colors } from '../theme';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_CLIENTS = {
  clientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? 'unconfigured',
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
};

// Android OAuth clients only accept their own reversed client ID as the redirect scheme
// (com.googleusercontent.apps.<guid>:/oauthredirect). The auth-session default of
// <applicationId>:/oauthredirect is rejected by Google with "Custom URI scheme is not enabled".
const ANDROID_GUID = (process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '').replace(/\.apps\.googleusercontent\.com$/, '');
const GOOGLE_REDIRECT_URI = Platform.select({
  android: ANDROID_GUID ? `com.googleusercontent.apps.${ANDROID_GUID}:/oauthredirect` : undefined,
  default: undefined,
});

export default function AuthScreen() {
  const { login, register, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', household_name: '' });
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});

  const googleConfigured = !!(
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
  );
  const [, , googlePrompt] = Google.useIdTokenAuthRequest({ ...GOOGLE_CLIENTS, redirectUri: GOOGLE_REDIRECT_URI });

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const isRegister = mode === 'register';

  const googleSignIn = async () => {
    setGoogleBusy(true);
    setError(null);
    try {
      const result = await googlePrompt();
      if (result?.type === 'success' && result.params?.id_token) {
        await loginWithGoogle(result.params.id_token);
      } else if (result && result.type !== 'dismiss' && result.type !== 'cancel') {
        setError('Google sign-in was not completed. Please try again.');
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setGoogleBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      if (isRegister) {
        await register({ name: form.name.trim(), email: form.email.trim(), password: form.password, household_name: form.household_name.trim() || undefined });
      } else {
        await login({ email: form.email.trim(), password: form.password });
      }
    } catch (e) {
      setErrors(fieldErrors(e));
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const canSubmit = form.email.trim() && form.password && (!isRegister || form.name.trim());

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: 28 }}>
            <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' }}>
              <PawPrint size={36} color="#fff" fill="#fff" />
            </View>
            <T w="black" size={30} style={{ marginTop: 12 }}>
              PetCare<T w="black" size={30} color={colors.orange}>+</T>
            </T>
            <T w="regular" size={15} color={colors.mute} style={{ textAlign: 'center', marginTop: 4 }}>
              Care together, every day.
            </T>
          </View>

          {isRegister ? <Field label="Your name" value={form.name} onChangeText={set('name')} placeholder="Coca" autoComplete="name" error={errors.name?.[0]} /> : null}
          <Field label="Email" value={form.email} onChangeText={set('email')} placeholder="you@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address" error={errors.email?.[0]} />
          <Field label="Password" value={form.password} onChangeText={set('password')} placeholder="At least 8 characters" secureTextEntry autoComplete={isRegister ? 'new-password' : 'current-password'} error={errors.password?.[0]} />
          {isRegister ? <Field label="Household name (optional)" value={form.household_name} onChangeText={set('household_name')} placeholder="Happy Paws Home" /> : null}

          {error && !Object.keys(errors).length ? (
            <T w="bold" size={13} color={colors.red} style={{ marginBottom: 10 }}>
              {error}
            </T>
          ) : null}
          <PrimaryButton title={isRegister ? 'Create account' : 'Log in'} loading={busy} disabled={!canSubmit || googleBusy} onPress={submit} />
          {googleConfigured ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 14 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.track }} />
                <T w="bold" size={12} color={colors.mute}>
                  OR
                </T>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.track }} />
              </View>
              <PrimaryButton title="Continue with Google" loading={googleBusy} disabled={busy} color="#fff" textColor={colors.ink} style={{ borderWidth: 1, borderColor: colors.border }} onPress={googleSignIn} />
              <T w="regular" size={11} color={colors.mute} style={{ textAlign: 'center', marginTop: 6 }}>
                Google accounts are verified automatically — no code needed.
              </T>
            </>
          ) : null}
          <PrimaryButton
            title={isRegister ? 'I already have an account' : 'Create a new account'}
            small
            color="transparent"
            textColor={colors.orangeDark}
            style={{ marginTop: 8 }}
            onPress={() => {
              setMode(isRegister ? 'login' : 'register');
              setError(null);
              setErrors({});
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
