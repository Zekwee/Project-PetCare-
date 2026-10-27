import { MailCheck, PawPrint } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Field, PrimaryButton, T } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage, fieldErrors } from '../services/api';
import { colors } from '../theme';

const RESEND_SECONDS = 60;

export default function VerifyEmailScreen() {
  const { user, verifyEmail, resendVerification, logout } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    timer.current = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer.current);
  }, [cooldown > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      await verifyEmail(code.trim());
    } catch (e) {
      setError(fieldErrors(e).code?.[0] ?? errorMessage(e));
      setBusy(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError(null);
    setSent(false);
    try {
      await resendVerification();
      setSent(true);
      setCooldown(RESEND_SECONDS);
    } catch (e) {
      setError(fieldErrors(e).code?.[0] ?? errorMessage(e));
    } finally {
      setResending(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: 28 }}>
            <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' }}>
              <PawPrint size={36} color={colors.onAccent} fill={colors.onAccent} />
            </View>
            <T w="black" size={30} style={{ marginTop: 12 }}>
              PetCare<T w="black" size={30} color={colors.orange}>+</T>
            </T>
          </View>

          <View style={{ alignItems: 'center', marginBottom: 20, gap: 6 }}>
            <MailCheck size={28} color={colors.orangeDark} />
            <T w="black" size={20} style={{ textAlign: 'center' }}>
              Check your email
            </T>
            <T w="regular" size={14} color={colors.mute} style={{ textAlign: 'center', lineHeight: 20 }}>
              We sent a 6-digit code to {user?.email}. Enter it below to verify your account.
            </T>
          </View>

          <Field
            label="Verification code"
            value={code}
            onChangeText={(v) => setCode(v.replace(/[^0-9]/g, '').slice(0, 6))}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            error={error}
            style={{ textAlign: 'center', letterSpacing: 8, fontSize: 22 }}
          />

          <PrimaryButton title="Verify email" loading={busy} disabled={code.trim().length !== 6} onPress={verify} />
          <PrimaryButton
            title={cooldown > 0 ? `Resend code (${cooldown}s)` : sent ? 'Code sent — check your inbox' : 'Resend code'}
            small
            color="transparent"
            textColor={colors.orangeDark}
            loading={resending}
            disabled={cooldown > 0}
            style={{ marginTop: 8 }}
            onPress={resend}
          />
          <PrimaryButton title="Use a different account" small color="transparent" textColor={colors.mute} style={{ marginTop: 4 }} onPress={logout} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
