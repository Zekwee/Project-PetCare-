# PetCare+ 🐾

A household pet-care tracker: shared feeding schedules, care tasks, medical
records, reminders, streaks & rewards — with a built-in pet assistant.

Two apps live in this repository:

| Folder | What it is |
| --- | --- |
| `Pet_Care-backend/` | Laravel 13 + Sanctum REST API (PHP 8.3) |
| `petcare-mobile/` | Expo React Native app (SDK 57) — Android, iOS & web |
| `petcare-mockup/` | Original UI mockup sources |

## Features

- **Care tasks & schedules** — feeding, water, medication, grooming, cleaning
  and record reminders on a monthly calendar, with per-pet assignment and
  validation warnings (e.g. overlapping meals).
- **Shared households** — invite family by email code or QR scan, roles
  (owner / caregiver / pet helper), and live syncing of pets, tasks and
  records. Invitees get push + in-app notifications; the owner is notified
  when an invite is accepted.
- **Medical records** — OCR-assisted scanning (OCR.space) that pre-fills the
  title, type, date and next-due date, plus a digital vaccination card per pet.
- **Smart healthcare recommendations** — species/age/weight-aware care tips
  generated from the pet's profile, records and schedules (general guidance
  only, not medical diagnosis).
- **Streaks & rewards** — XP, levels and badges; a streak day counts after
  three completed tasks spanning morning, afternoon and evening (local
  timezone aware).
- **Paw AI assistant** — isolated chat sessions with history.
- **Authentication** — email/password with 6-digit email verification,
  Google sign-in (native on Android/iOS, browser on web), and password
  reset via emailed code.
- **Notifications** — Expo push + in-app bell panel with timestamps, deep
  links into pets, schedules, household and rewards.

## Tech stack

- **Backend:** Laravel 13, Sanctum tokens, Pest tests, `firebase/php-jwt`
  for Google ID-token verification, OCR.space for document scanning,
  Gmail SMTP for transactional email.
- **Mobile:** Expo SDK 57 / React Native 0.86 (New Architecture),
  React Query, Reanimated 4 + Worklets, expo-notifications, expo-audio,
  `@react-native-google-signin/google-signin`.

## Setup

### Backend

```bash
cd Pet_Care-backend
composer install
cp .env.example .env        # fill in DB, MAIL_*, GOOGLE_CLIENT_IDS, OCR_API_KEY
php artisan key:generate
php artisan migrate
php artisan serve           # http://localhost:8000
```

Push notifications and reminders need workers running in development:

```bash
php artisan queue:work      # sends queued push notifications
php artisan schedule:work   # runs petcare:send-reminders every minute
```

### Mobile

```bash
cd petcare-mobile
npm install
cp .env.example .env.local  # EXPO_PUBLIC_API_URL, EXPO_PUBLIC_GOOGLE_*_CLIENT_ID
npx expo start
```

OAuth flows require an **EAS development build** (Expo Go cannot register
custom URL schemes):

```bash
eas build --profile development --platform android
```

## Testing

```bash
cd Pet_Care-backend && php artisan test   # Pest feature tests
cd petcare-mobile && npx eslint src/ && npm test
```
