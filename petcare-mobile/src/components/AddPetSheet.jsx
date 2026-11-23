import { useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { refreshData } from '../hooks/useApi';
import { errorMessage, fieldErrors, filePart, petApi } from '../services/api';
import { colors } from '../theme';
import { PetGlyph, PetTypeIcon } from './PetGlyphs';
import { confirmDialog } from '../utils/dialog';
import { suggestBreeds } from '../utils/breeds';
import { resolvePetTypeKey } from '../utils/petType';
import { chooseImageSource, optimizePhoto, pickImage } from '../utils/pickImage';
import BottomSheet from './BottomSheet';
import { Chip, Field, PrimaryButton, T } from './ui';

const SPECIES = [
  ['dog', 'Dog'],
  ['cat', 'Cat'],
  ['other', 'Other'],
];

const empty = { name: '', species: 'dog', breed: '', birth_year: '', weight: '', sex: 'unknown', color: '', microchip_number: '', sterilized: null };

function PetForm({ onClose, pet, onDeleted }) {
  const qc = useQueryClient();
  const editing = !!pet;
  const [form, setForm] = useState(
    pet ? {
      name: pet.name, species: pet.species, breed: pet.breed ?? '',
      birth_year: pet.birth_year != null ? String(pet.birth_year) : (pet.birthdate?.slice(0, 4) ?? ''),
      weight: pet.weight != null ? String(pet.weight) : '', sex: pet.sex ?? 'unknown',
      color: pet.color ?? '', microchip_number: pet.microchip_number ?? '', sterilized: pet.sterilized ?? null,
    } : empty,
  );
  const [passportOpen, setPassportOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const choosePhoto = () =>
    chooseImageSource(async (source) => {
      const asset = await pickImage(source, { allowsEditing: true, aspect: [1, 1] });
      if (asset) setPhoto(asset);
    }, 'Pet photo');

  const save = async () => {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const body = new FormData();
      body.append('name', form.name.trim());
      body.append('species', form.species);
      if (form.breed.trim()) body.append('breed', form.breed.trim());
      body.append('birth_year', form.birth_year.trim());
      body.append('sex', form.sex);
      body.append('color', form.color.trim());
      body.append('microchip_number', form.microchip_number.trim());
      body.append('sterilized', form.sterilized === null ? '' : (form.sterilized ? '1' : '0'));
      if (form.weight.trim()) body.append('weight', form.weight.trim());
      if (photo) body.append('photo', await filePart(await optimizePhoto(photo), 'pet.jpg'));
      const res = await (editing ? petApi.update(pet.id, body) : petApi.create(body));
      const savedPet = res?.data ?? res;
      if (savedPet?.id) {
        qc.setQueryData(['pets'], (old) => {
          if (!Array.isArray(old)) return old;
          return editing ? old.map((p) => (p.id === savedPet.id ? savedPet : p)) : [...old, savedPet];
        });
      }
      refreshData(qc);
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy) return;
    const ok = await confirmDialog({
      title: `Remove ${pet.name}?`,
      message: 'This removes the pet along with its feeding log, tasks and records.',
      confirmText: 'Remove',
      cancelText: 'Keep',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await petApi.remove(pet.id);
      qc.setQueryData(['pets'], (old) => (Array.isArray(old) ? old.filter((p) => p.id !== pet.id) : old));
      refreshData(qc);
      onClose();
      onDeleted?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const breedOptions = suggestBreeds(form.species, form.breed);
  const preview = photo?.uri ?? pet?.photo_url;

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose pet photo" onPress={choosePhoto} style={({ pressed }) => ({ alignSelf: 'center', marginBottom: 16, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.peach, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {preview && failedPreviewUrl !== preview ? (
            <Image source={{ uri: preview }} onError={() => setFailedPreviewUrl(preview)} style={{ width: 96, height: 96 }} />
          ) : (
            <PetGlyph pet={form} size={62} />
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
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {SPECIES.map(([key, label]) => (
          <View key={key} style={{ flex: 1 }}>
            <Chip
              icon={
                <PetTypeIcon
                  typeKey={key === 'other' ? resolvePetTypeKey({ species: 'other', breed: form.breed }) : key}
                  size={15}
                  color={form.species === key ? colors.onAccent : colors.mute}
                />
              }
              label={label}
              on={form.species === key}
              onPress={() => set('species')(key)}
            />
          </View>
        ))}
      </View>
      <Field label="Pet name" value={form.name} onChangeText={set('name')} placeholder="Pet name" maxLength={100} error={errors.name?.[0]} />
      <Field label="Breed" value={form.breed} onChangeText={set('breed')} placeholder="Type or pick a breed" maxLength={100} error={errors.breed?.[0]}>
        {breedOptions.length ? (
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 8 }}>
            {breedOptions.map((b) => (
              <Chip key={b} label={b} on={false} onPress={() => set('breed')(b)} />
            ))}
          </ScrollView>
        ) : null}
      </Field>
      <Field label="Birth year (YYYY)" value={form.birth_year} onChangeText={set('birth_year')} placeholder="e.g. 2022" keyboardType="number-pad" maxLength={4} error={errors.birth_year?.[0]} />
      <Field label="Weight (kg)" value={form.weight} onChangeText={set('weight')} placeholder="e.g. 12.5" keyboardType="decimal-pad" error={errors.weight?.[0]} />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: passportOpen }}
        onPress={() => setPassportOpen((open) => !open)}
        style={{ paddingVertical: 14, marginBottom: 8 }}
      >
        <T w="bold" color={colors.orangeDark}>{passportOpen ? 'Hide passport details' : 'Passport details (optional)'}</T>
      </Pressable>
      {passportOpen ? (
        <View style={{ marginBottom: 16 }}>
          <T size={13} color={colors.mute} style={{ marginBottom: 8 }}>Sex</T>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            {['male', 'female', 'unknown'].map((sex) => (
              <Chip key={sex} label={sex === 'unknown' ? 'Unknown' : sex === 'male' ? 'Male' : 'Female'} on={form.sex === sex} onPress={() => set('sex')(sex)} />
            ))}
          </View>
          {errors.sex?.[0] ? <T size={13} color={colors.red}>{errors.sex[0]}</T> : null}
          <Field label="Color / markings" value={form.color} onChangeText={set('color')} placeholder="e.g. Gray tabby" maxLength={100} error={errors.color?.[0]} />
          <Field label="Microchip number" value={form.microchip_number} onChangeText={set('microchip_number')} placeholder="If recorded by your vet" maxLength={100} autoCapitalize="none" error={errors.microchip_number?.[0]} />
          <T size={13} color={colors.mute} style={{ marginBottom: 8 }}>Spayed / neutered</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {[[null, 'Unknown'], [true, 'Yes'], [false, 'No']].map(([value, label]) => (
              <Chip key={label} label={label} on={form.sterilized === value} onPress={() => set('sterilized')(value)} />
            ))}
          </View>
          {errors.sterilized?.[0] ? <T size={13} color={colors.red}>{errors.sterilized[0]}</T> : null}
        </View>
      ) : null}
      {error && !Object.keys(errors).length ? (
        <T w="bold" size={13} color={colors.red} style={{ marginBottom: 8 }}>
          {error}
        </T>
      ) : null}
      <PrimaryButton title={editing ? 'Save changes' : 'Save pet'} loading={busy} disabled={!form.name.trim()} onPress={save} />
      {editing ? <PrimaryButton title="Remove pet" color={colors.red} small loading={busy} disabled={busy} style={{ marginTop: 12 }} onPress={remove} /> : null}
    </>
  );
}

export default function AddPetSheet({ visible, onClose, pet, onDeleted }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={pet ? `Edit ${pet.name}` : 'Add a pet'}>
      <PetForm onClose={onClose} pet={pet} onDeleted={onDeleted} />
    </BottomSheet>
  );
}
