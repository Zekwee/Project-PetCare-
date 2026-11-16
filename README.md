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

## Hostinger VPS deployment

Deploy the Laravel backend to a self-managed Ubuntu VPS. Build the Expo mobile
app separately with EAS and point `EXPO_PUBLIC_API_URL` at the VPS API.

Install and configure Nginx, PHP 8.3+ with the required extensions, Composer,
MySQL, SSH access, a firewall, and HTTPS. Use a non-root deployment user.
Clone the repository with that user (configure read-only GitHub access if private):

```bash
git clone https://github.com/Zekwee/Project-PetCare-.git /var/www/petcare
cd /var/www/petcare/Pet_Care-backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
```

Configure the production `.env` before continuing: `APP_ENV=production`,
`APP_DEBUG=false`, `APP_URL`, MySQL `DB_*`, SMTP `MAIL_*`,
`GOOGLE_CLIENT_IDS`, assistant/OCR keys, and `CORS_ALLOWED_ORIGINS`.
Keep secrets on the server; never commit `.env`. For local VPS storage, use
`FILESYSTEM_DISK=local`, `PUBLIC_DISK_DRIVER=local`, and
`QUEUE_CONNECTION=database`.

For a fresh installation only, generate the application key, then initialize:

```bash
php artisan key:generate
php artisan migrate --force
php artisan db:seed --class=AchievementSeeder --force
php artisan storage:link
php artisan optimize
```

Point Nginx's document root at `/var/www/petcare/Pet_Care-backend/public`,
configure PHP-FPM and HTTPS, and grant the web/worker users write access only
where needed (`storage` and `bootstrap/cache`). Keep the repository root and
`.env` outside the public document root.

Configure Supervisor or systemd to keep `php artisan queue:work --tries=3
--timeout=60` running from the backend directory (below the database queue's
90-second retry interval). Run the scheduler every minute
with a cron entry for the application user:

```cron
* * * * * cd /var/www/petcare/Pet_Care-backend && /usr/bin/php artisan schedule:run >> /var/www/petcare/Pet_Care-backend/storage/logs/scheduler.log 2>&1
```

For updates, back up the database and uploaded files first, then run as the
deployment user:

```bash
cd /var/www/petcare
git pull --ff-only origin main
cd Pet_Care-backend
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan optimize
php artisan queue:restart
```

Keep the existing `APP_KEY` on updates. Verify `/up`, `/api/health`, login,
uploads, and scheduled notifications. Replace the Laravel Cloud API URLs in
`petcare-mobile/eas.json` with the new HTTPS API URL and create a new mobile
build. This deployment uses the repository directly; no backend-only branch or
GitHub Actions workflow is required.

## Testing

```bash
cd Pet_Care-backend && php artisan test   # Pest feature tests
cd petcare-mobile && npx eslint src/ && npm test
```
