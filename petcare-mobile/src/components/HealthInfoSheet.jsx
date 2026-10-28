import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { refreshData } from '../hooks/useApi';
import { errorMessage, fieldErrors, petApi } from '../services/api';
import { colors } from '../theme';
import BottomSheet from './BottomSheet';
import { Field, PrimaryButton, T } from './ui';

function InfoForm({ pet, onClose }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    allergies: pet.allergies ?? '',
    medications: pet.medications ?? '',
    conditions: pet.conditions ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const body = new FormData();
      Object.entries(form).forEach(([k, v]) => body.append(k, v.trim()));
      await petApi.update(pet.id, body);
      await refreshData(qc);
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible onClose={onClose} title={`${pet.name}'s health info`}>
      <Field label="Allergies" value={form.allergies} onChangeText={set('allergies')} placeholder="e.g. Chicken, Wheat, Pollen" maxLength={500} error={errors.allergies?.[0]} />
      <Field label="Current medications" value={form.medications} onChangeText={set('medications')} placeholder="e.g. Heartgard, Flea preventive" maxLength={500} error={errors.medications?.[0]} />
      <Field label="Medical conditions" value={form.conditions} onChangeText={set('conditions')} placeholder="e.g. Arthritis, Skin sensitivity" maxLength={500} error={errors.conditions?.[0]} />
      {error && !Object.keys(errors).length ? (
        <T w="bold" size={13} color={colors.red} style={{ marginBottom: 8 }}>
          {error}
        </T>
      ) : null}
      <PrimaryButton title="Save health info" loading={busy} onPress={save} />
    </BottomSheet>
  );
}

export default function HealthInfoSheet({ visible, ...props }) {
  return visible ? <InfoForm {...props} /> : null;
}
