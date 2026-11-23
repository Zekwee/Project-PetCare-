import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { Heart, Syringe, Utensils } from 'lucide-react-native';

import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CatGlyph, DogGlyph } from '../components/PetGlyphs';
import BottomSheet from '../components/BottomSheet';
import SettingsInfo, { INFO_TITLES } from '../components/SettingsInfo';
import { EASE_OUT, Field, PrimaryButton, T, useReducedMotion } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { authApi, errorMessage, fieldErrors, retryAfterSeconds } from '../services/api';
import { colors, themedStyles } from '../theme';

WebBrowser.maybeCompleteAuthSession();

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

const GOOGLE_CLIENTS = {
  clientId: WEB_CLIENT_ID ?? 'unconfigured',
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
};

const NativeSignin = Platform.OS === 'web' ? null : require('@react-native-google-signin/google-signin');

function OrbitBadge({ children, style, delay, reduced }) {
  const float = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    float.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 950, easing: Easing.inOut(Easing.quad) }),
            withTiming(0, { duration: 950, easing: Easing.inOut(Easing.quad) }),
          ),
          -1,
          true,
        ),
      ),
    );
  }, [delay, float, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -float.get() * 8 },
      { rotate: `${(float.get() - 0.5) * 12}deg` },
      { scale: 0.94 + float.get() * 0.1 },
    ],
  }));

  return <Animated.View style={[styles.orbitBadge, style, animStyle]}>{children}</Animated.View>;
}

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { login, register, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState('login');
  const [policyPage, setPolicyPage] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', household_name: '', code: '', password_confirmation: '' });
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [clock, setClock] = useState(0);
  const cooldown = Math.max(0, Math.ceil((cooldownUntil - clock) / 1000));
  useEffect(() => {
    if (!cooldownUntil) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (now >= cooldownUntil) setCooldownUntil(0);
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  const handleError = (e, fallback) => {
    const seconds = retryAfterSeconds(e);
    if (seconds) {
      const now = Date.now();
      setClock(now);
      setCooldownUntil(now + seconds * 1000);
    }
    setErrors(fieldErrors(e));
    setError(errorMessage(e, fallback));
  };


  const headerDrop = useSharedValue(reduced ? 1 : 0);
  const mascotEnter = useSharedValue(reduced ? 1 : 0);
  const mascotBob = useSharedValue(0);
  const formRise = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) return;
    headerDrop.set(withSpring(1, { duration: 480, dampingRatio: 0.86 }));
    mascotEnter.set(withDelay(180, withSpring(1, { duration: 540, dampingRatio: 0.76 })));
    formRise.set(withDelay(120, withTiming(1, { duration: 420, easing: EASE_OUT })));
    mascotBob.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        true,
      ),
    );
  }, [formRise, headerDrop, mascotBob, mascotEnter, reduced]);

  const headerStyle = useAnimatedStyle(() => ({
    opacity: headerDrop.get(),
    transform: [{ translateY: (1 - headerDrop.get()) * -90 }],
  }));

  const mascotStyle = useAnimatedStyle(() => ({
    opacity: mascotEnter.get(),
    transform: [
      { translateX: (1 - mascotEnter.get()) * 90 },
      { translateY: -mascotBob.get() * 7 },
      { rotate: `${(mascotBob.get() - 0.5) * 3}deg` },
    ],
  }));

  const formStyle = useAnimatedStyle(() => ({
    opacity: formRise.get(),
    transform: [{ translateY: (1 - formRise.get()) * 36 }],
  }));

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
      handleError(e);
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
      handleError(e);
    } finally {
      setBusy(false);
    }
  };

  const googleSignIn = async () => {
    if (busy || googleBusy || cooldownUntil > Date.now()) return;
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
          setError('Google sign-in failed - no ID token returned.');
        }
      }
    } catch (e) {
      const code = e?.code;
      if (code === 'PLAY_SERVICES_NOT_AVAILABLE') {
        setError('Google Play Services is required for Google sign-in.');
      } else if (code === 'DEVELOPER_ERROR') {
        setError('Google sign-in is unavailable. Please try again later.');
      } else if (code !== 'SIGN_IN_CANCELLED' && code !== 'IN_PROGRESS' && code !== 'ASYNC_OP_IN_PROGRESS') {
        handleError(e, 'Google sign-in failed. Please try again.');
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const submit = async () => {
    if (busy || googleBusy || cooldownUntil > Date.now()) return;
    if (mode === 'forgot') return sendReset();
    if (mode === 'reset') return doReset();
    setBusy(true);
    setError(null);
    setErrors({});
    setNotice(null);
    try {
      if (isRegister) {
        await register({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          household_name: form.household_name.trim() || undefined,
        });
      } else {
        await login({ email: form.email.trim(), password: form.password });
      }
    } catch (e) {
      handleError(e);
      setBusy(false);
    }
  };

  const canSubmit = isRecovery
    ? mode === 'forgot'
      ? !!form.email.trim()
      : form.code.trim().length === 6 && form.password && form.password_confirmation
    : form.email.trim() && form.password && (!isRegister || form.name.trim());

  const heading = mode === 'forgot' ? 'Forgot Password' : mode === 'reset' ? 'Reset Password' : isRegister ? 'Create Account' : 'Welcome Back';

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          {/* Curved animated hero header matching the TikTok Foodie showcase */}
          <Animated.View style={headerStyle}>
            <View
              style={[styles.hero, { paddingTop: insets.top + 20, backgroundColor: colors.ember }]}>
              <View style={styles.heroGlow} pointerEvents="none" />
              <View style={styles.heroLeft}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                  <T w="black" size={30} color={colors.onAccent}>
                    PetCare
                  </T>
                  <T w="black" size={32} color={colors.goldSoft}>
                    +.
                  </T>
                </View>
                <T w="regular" size={13} color="rgba(255,255,255,0.85)" style={{ marginTop: 6, lineHeight: 19 }}>
                  Healthy routines,{'\n'}right at home.
                </T>
              </View>

              <Animated.View style={[styles.heroRight, mascotStyle]} pointerEvents="none">
                <View style={styles.mascotAura} />
                <OrbitBadge style={{ top: 4, left: 6 }} delay={0} reduced={reduced}>
                  <Utensils size={13} color={colors.goldSoft} />
                </OrbitBadge>
                <OrbitBadge style={{ top: 10, right: 4 }} delay={280} reduced={reduced}>
                  <Heart size={13} color={colors.onAccent} />
                </OrbitBadge>
                <OrbitBadge style={{ bottom: 10, left: 2 }} delay={520} reduced={reduced}>
                  <Syringe size={13} color={colors.goldSoft} />
                </OrbitBadge>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' }}>
                  <CatGlyph size={38} color={colors.onAccent} strokeWidth={1.85} />
                  <View style={{ marginLeft: -4 }}>
                    <DogGlyph size={56} color={colors.onAccent} strokeWidth={1.85} />
                  </View>
                </View>
              </Animated.View>
            </View>
          </Animated.View>

          <Animated.View style={[styles.formWrap, formStyle]}>
            <T w="black" size={26} style={{ marginBottom: 4 }}>
              {heading}
            </T>
            <T w="regular" size={14} color={colors.mute} style={{ marginBottom: 18 }}>
              {mode === 'forgot'
                ? "We'll email you a 6-digit reset code."
                : mode === 'reset'
                  ? 'Enter the code from your email and pick a new password.'
                  : isRegister
                    ? 'Start tracking feedings, schedules, and health records.'
                    : 'Sign in to check on your pets and today’s care.'}
            </T>

            {notice ? (
              <T w="bold" size={13} color={colors.sageDark} style={{ marginBottom: 10 }}>
                {notice}
              </T>
            ) : null}

            {isRegister ? (
              <Field label="Your name" value={form.name} onChangeText={set('name')} placeholder="Coca" autoComplete="name" maxLength={255} error={errors.name?.[0]} />
            ) : null}
            <Field
              label="Email"
              value={form.email}
              onChangeText={set('email')}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              maxLength={255}
              error={errors.email?.[0]}
            />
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
            {mode !== 'forgot' ? (
              <Field
                label={mode === 'reset' ? 'New password' : 'Password'}
                value={form.password}
                onChangeText={set('password')}
                placeholder="At least 8 characters"
                secureTextEntry
                autoComplete={isRegister || mode === 'reset' ? 'new-password' : 'current-password'}
                error={errors.password?.[0]}
              />
            ) : null}
            {mode === 'reset' ? (
              <Field
                label="Confirm new password"
                value={form.password_confirmation}
                onChangeText={set('password_confirmation')}
                placeholder="Repeat your new password"
                secureTextEntry
                autoComplete="new-password"
                error={errors.password_confirmation?.[0]}
              />
            ) : null}
            {isRegister ? (
              <Field label="Household name (optional)" value={form.household_name} onChangeText={set('household_name')} placeholder="Happy Paws Home" maxLength={255} />
            ) : null}

            {mode === 'login' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMode('forgot');
                  setError(null);
                  setErrors({});
                  setNotice(null);
                }}
                style={({ pressed }) => ({ alignSelf: 'flex-end', marginTop: -4, marginBottom: 12, minHeight: 32, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                <T w="bold" size={13} color={colors.orangeDark}>
                  Forgot Password?
                </T>
              </Pressable>
            ) : null}

            {error && !Object.keys(errors).length ? (
              <T w="bold" size={13} color={colors.red} style={{ marginBottom: 10 }}>
                {error}
              </T>
            ) : null}

            {cooldown > 0 ? (
              <T w="bold" size={13} color={colors.mute} style={{ marginBottom: 10 }}>
                Try again in {cooldown}s.
              </T>
            ) : null}

            <PrimaryButton
              title={mode === 'forgot' ? 'Send reset code' : mode === 'reset' ? 'Reset password' : isRegister ? 'Create account' : 'Log In'}
              loading={busy}
              disabled={!canSubmit || busy || googleBusy || cooldown > 0}
              onPress={submit}
            />

            {!isRecovery && googleConfigured ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 14 }}>
                  <View style={{ flex: 1, height: 1, backgroundColor: colors.track }} />
                  <T w="bold" size={12} color={colors.mute}>
                    Or continue with
                  </T>
                  <View style={{ flex: 1, height: 1, backgroundColor: colors.track }} />
                </View>
                <PrimaryButton
                  title="Continue with Google"
                  loading={googleBusy}
                  disabled={busy || googleBusy || cooldown > 0}
                  color={colors.white}
                  textColor={colors.ink}
                  style={{ borderWidth: 1, borderColor: colors.border }}
                  onPress={googleSignIn}
                />
                <T w="regular" size={11} color={colors.mute} style={{ textAlign: 'center', marginTop: 6 }}>
                  Google accounts are verified automatically - no code needed.
                </T>
              </>
            ) : null}

            <PrimaryButton
              title={isRecovery ? 'Back to log in' : isRegister ? 'Already have an account? Log In' : "Don't have an account? Sign Up"}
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12 }}>
              {['terms', 'privacy'].map((page) => (
                <Pressable key={page} accessibilityRole="button" onPress={() => setPolicyPage(page)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                  <T w="bold" size={12} color={colors.orangeDark}>{INFO_TITLES[page]}</T>
                </Pressable>
              ))}
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
      <BottomSheet visible={!!policyPage} onClose={() => setPolicyPage(null)} title={INFO_TITLES[policyPage] ?? ''}>
        <SettingsInfo page={policyPage} onBack={() => setPolicyPage(null)} backLabel="Back to sign in" />
      </BottomSheet>
    </View>
  );
}

const styles = themedStyles(() => ({
  hero: {
    minHeight: 224,
    paddingHorizontal: 24,
    paddingBottom: 24,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    right: -24,
    top: -30,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(253,230,138,0.18)',
  },
  heroLeft: {
    flex: 1,
    paddingRight: 8,
  },
  heroRight: {
    width: 146,
    height: 136,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotAura: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  orbitBadge: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  formWrap: {
    paddingHorizontal: 24,
    paddingTop: 24,
  },
}));
