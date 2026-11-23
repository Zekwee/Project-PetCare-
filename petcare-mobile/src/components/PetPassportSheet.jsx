import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { errorMessage, petApi } from '../services/api';
import { colors, speciesLabel } from '../theme';
import { notify } from '../utils/dialog';
import { formatDate } from '../utils/format';
import BottomSheet from './BottomSheet';
import { PetPhoto } from './PetCard';
import { ErrorState, PrimaryButton, Skeleton, T } from './ui';

export default function PetPassportSheet({ visible, onClose, petId }) {
  const passport = useQuery({ queryKey: ['pet-passport', petId], enabled: visible && !!petId, staleTime: 0, queryFn: () => petApi.passport(petId) });
  const [downloading, setDownloading] = useState(false);
  const data = passport.data;
  const pet = data?.pet;
  const download = async () => {
    setDownloading(true);
    try {
      // Request a fresh signed link instead of reusing one that may have expired.
      const fresh = await petApi.passport(petId);
      await Linking.openURL(fresh.download_url);
    } catch (error) {
      notify('Could not download passport', errorMessage(error), 'error');
    } finally {
      setDownloading(false);
    }
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Pet passport">
      {passport.isLoading ? <Skeleton height={220} /> : passport.isError ? <ErrorState message={errorMessage(passport.error)} onRetry={passport.refetch} /> : pet ? (
        <View style={{ gap: 16 }}>
          <View style={{ gap: 4 }}>
            <PetPhoto pet={pet} height={76} style={{ width: 76 }} />
            <T w="black" size={26}>{pet.name}</T>
            <T w="regular" size={13} color={colors.mute}>{data.reference}</T>
          </View>
          {[
            ['Species', speciesLabel[pet.species] ?? pet.species], ['Breed', pet.breed], ['Birth year', pet.birth_year],
            ['Sex', pet.sex], ['Color / markings', pet.color], ['Microchip number', pet.microchip_number],
            ['Sterilized', pet.sterilized == null ? null : pet.sterilized ? 'Yes (household entry)' : 'No (household entry)'],
            ['Household owner', data.owner?.name], ['Owner email', data.owner?.email], ['Allergies', pet.allergies],
            ['Conditions', pet.conditions], ['Medications', pet.medications],
          ].map(([label, value]) => (
            <View key={label} style={{ gap: 3 }}>
              <T w="bold" size={12} color={colors.mute}>{label}</T>
              <T w="regular" size={15} selectable>{value == null || value === '' ? 'Not recorded' : String(value)}</T>
            </View>
          ))}
          <T w="extra" size={18}>Vaccination &amp; care records</T>
          {data.records.length ? data.records.map((record) => (
            <View key={record.id} style={{ gap: 4, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <T w="extra" size={15}>{record.title}</T>
              {record.vaccine_name ? <T w="bold" size={14}>{record.vaccine_name}</T> : null}
              <T w="regular" size={13}>Recorded: {formatDate(record.date)}</T>
              {record.next_due_date ? <T w="regular" size={13}>Next due: {formatDate(record.next_due_date)}</T> : null}
              <T w="regular" size={13} color={colors.mute}>{[record.vet_name, record.clinic_name].filter(Boolean).join(' / ') || 'Veterinarian / clinic not recorded'}</T>
            </View>
          )) : <T w="regular" size={14} color={colors.mute}>No medical records recorded yet. Add one from Scan or Medical Records.</T>}
          <T w="regular" size={12} color={colors.mute} style={{ lineHeight: 19 }}>{data.notice}</T>
          <PrimaryButton title="Download passport PDF" loading={downloading} onPress={download} />
        </View>
      ) : null}
    </BottomSheet>
  );
}
