import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { PawPrint } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton, Field, T } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { authApi, errorMessage, fieldErrors } from '../services/api';
import { colors } from '../theme';

WebBrowser.maybeCompleteAuthSession();

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

const GOOGLE_CLIENTS = {
  clientId: WEB_CLIENT_ID ?? 'unconfigured',
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
};

// Google does not allow custom-scheme OAuth redirects for Android clients, so native
// sign-in goes through the Google Sign-In sheet (Play Services). Web keeps the
// browser auth-session flow. Loaded lazily so the web bundle never touches it.
const NativeSignin = Platform.OS === 'web' ? null : require('@react-native-google-signin/google-signin');

export default function AuthScreen() {
  const { login, register, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', household_name: '', code: '', password_confirmation: '' });
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);

  const googleConfigured = !!WEB_CLIENT_ID;
  const [, , googlePrompt] = Google.useIdTokenAuthRequest(GOOGLE_CLIENTS);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const isRegister = mode === 'register';
  const isRecovery = mode === 'forgot' || mode === 'reset';

  const backToLogin = () => {
    setMode('login');
    setError(null);
    setErrors({});
    setForm((f) => ({ ...f, code: '', password_confirmation: '' }));
  };

  const sendReset = async () => {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await authApi.forgotPassword(form.email.trim());
      setMode('reset');
    } catch (e) {
      setErrors(fieldErrors(e));
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const doReset = async () => {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const res = await authApi.resetPassword({
        email: form.email.trim(),
        code: form.code.trim(),
        password: form.password,
        password_confirmation: form.password_confirmation,
      });
      setForm((f) => ({ ...f, code: '', password: '', password_confirmation: '' }));
      setMode('login');
      setNotice(res?.message ?? 'Password updated. You can log in with your new password.');
    } catch (e) {
      setErrors(fieldErrors(e));
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const googleSignIn = async () => {
    setGoogleBusy(true);
    setError(null);
    try {
      if (Platform.OS === 'web') {
        const result = await googlePrompt();
        if (result?.type === 'success' && result.params?.id_token) {
          await loginWithGoogle(result.params.id_token);
        } else if (result && result.type !== 'dismiss' && result.type !== 'cancel') {
          setError('Google sign-in was not completed. Please try again.');
        }
        return;
      }
      const { GoogleSignin } = NativeSignin;
      GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
      await GoogleSignin.hasPlayServices();
      const res = await GoogleSignin.signIn();
      if (res.type === 'success') {
        if (res.data.idToken) {
          await loginWithGoogle(res.data.idToken);
        } else {
          setError('Google sign-in failed — no ID token returned.');
        }
      }
    } catch (e) {
      const code = e?.code;
      if (code === 'PLAY_SERVICES_NOT_AVAILABLE') {
        setError('Google Play Services is required for Google sign-in.');
      } else if (code === 'DEVELOPER_ERROR') {
        setError('Google sign-in is misconfigured (SHA-1/package mismatch).');
      } else if (code !== 'SIGN_IN_CANCELLED' && code !== 'IN_PROGRESS' && code !== 'ASYNC_OP_IN_PROGRESS') {
        setError(errorMessage(e));
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const submit = async () => {
    if (mode === 'forgot') return sendReset();
    if (mode === 'reset') return doReset();
    setBusy(true);
    setError(null);
    setErrors({});
    setNotice(null);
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

  const canSubmit = isRecovery
    ? (mode === 'forgot' ? !!form.email.trim() : form.code.trim().length === 6 && form.password && form.password_confirmation)
    : form.email.trim() && form.password && (!isRegister || form.name.trim());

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
              {mode === 'forgot' ? "We'll email you a reset code." : mode === 'reset' ? 'Enter the code from your email and pick a new password.' : 'Care together, every day.'}
            </T>
          </View>

          {notice ? (
            <T w="bold" size={13} color={colors.sageDark} style={{ marginBottom: 10 }}>
              {notice}
            </T>
          ) : null}

          {isRegister ? <Field label="Your name" value={form.name} onChangeText={set('name')} placeholder="Coca" autoComplete="name" error={errors.name?.[0]} /> : null}
          <Field label="Email" value={form.email} onChangeText={set('email')} placeholder="you@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address" error={errors.email?.[0]} />
          {mode === 'reset' ? (
            <Field
              label="Reset code"
              value={form.code}
              onChangeText={(v) => set('code')(v.replace(/[^0-9]/g, '').slice(0, 6))}
              placeholder="123456"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              error={errors.code?.[0]}
              style={{ textAlign: 'center', letterSpacing: 8, fontSize: 22 }}
            />
          ) : null}
          {mode !== 'forgot' ? <Field label={mode === 'reset' ? 'New password' : 'Password'} value={form.password} onChangeText={set('password')} placeholder="At least 8 characters" secureTextEntry autoComplete={isRegister || mode === 'reset' ? 'new-password' : 'current-password'} error={errors.password?.[0]} /> : null}
          {mode === 'reset' ? <Field label="Confirm new password" value={form.password_confirmation} onChangeText={set('password_confirmation')} placeholder="Repeat your new password" secureTextEntry autoComplete="new-password" error={errors.password_confirmation?.[0]} /> : null}
          {isRegister ? <Field label="Household name (optional)" value={form.household_name} onChangeText={set('household_name')} placeholder="Happy Paws Home" /> : null}

          {mode === 'login' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMode('forgot');
                setError(null);
                setErrors({});
                setNotice(null);
              }}
              style={{ alignSelf: 'flex-end', marginTop: -4, marginBottom: 10, minHeight: 32, justifyContent: 'center' }}>
              <T w="bold" size={13} color={colors.orangeDark}>
                Forgot password?
              </T>
            </Pressable>
          ) : null}

          {error && !Object.keys(errors).length ? (
            <T w="bold" size={13} color={colors.red} style={{ marginBottom: 10 }}>
              {error}
            </T>
          ) : null}
          <PrimaryButton title={mode === 'forgot' ? 'Send reset code' : mode === 'reset' ? 'Reset password' : isRegister ? 'Create account' : 'Log in'} loading={busy} disabled={!canSubmit || googleBusy} onPress={submit} />
          {!isRecovery && googleConfigured ? (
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
            title={isRecovery ? 'Back to log in' : isRegister ? 'I already have an account' : 'Create a new account'}
            small
            color="transparent"
            textColor={colors.orangeDark}
            style={{ marginTop: 8 }}
            onPress={() => {
              if (isRecovery) backToLogin();
              else {
                setMode(isRegister ? 'login' : 'register');
                setError(null);
                setErrors({});
                setNotice(null);
              }
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
