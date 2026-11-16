# PetCare+ — System Analysis & Design

Mobile pet-care management app: Expo React Native client + Laravel API backend. Households of pet owners share pets, care tasks, feeding logs, medical records, and a gamified XP/streak reward system.

---

Reviewed against current source on November 16, 2026. Domain views omit framework tables (sessions, tokens, cache, jobs) and routine timestamps.

## 1. Data Modeling

### 1.1 Entity Identification

| # | Entity | Description |
|---|--------|-------------|
| 1 | **USER** | A registered pet parent. Signs in with email + OTP verification or Google. Owns profile, XP, streak, and notification settings. |
| 2 | **HOUSEHOLD** | A shared care space that groups members and pets (e.g. "coca's home"). |
| 3 | **HOUSEHOLD_USER** | Membership pivot — binds a user to a household with a role (`owner`, `caregiver`, `helper`). |
| 4 | **PET** | An animal belonging to one household (dog/cat/other), with breed, birthdate, weight, health notes, and photo. |
| 5 | **CARE_TASK** | A scheduled care item for a pet (feeding, water, medication, grooming, cleaning, records). May be assigned to a member; earns XP when completed. |
| 6 | **FEEDING_LOG** | A quick "fed the pet" entry stamped with who fed and when. |
| 7 | **MEDICAL_RECORD** | A filed health document per pet (vaccination, medication, document) with dates, vet/clinic, scanned file and OCR text. |
| 8 | **ACHIEVEMENT** | A badge definition (key, name, description, emoji). |
| 9 | **USER_ACHIEVEMENT** | A badge unlocked by a user inside a household. |
| 10 | **XP_EVENT** | An XP award ledger entry (points + reason) feeding the level system. |
| 11 | **NOTIFICATION_PREFERENCE** | Per-user toggles for feeding/medication/weekly-summary reminders. |
| 12 | **DEVICE_TOKEN** | A push-notification device registration per user. |
| 13 | **APP_NOTIFICATION** | An in-app + push notification (title, body, data, read state). |
| 14 | **ASSISTANT_CONVERSATION** | A Paw AI chat thread owned by a user within a household. |
| 15 | **ASSISTANT_MESSAGE** | One message in a Paw AI thread (role, content, action payload). |
| 16 | **PET_PHOTO** | A gallery photo with an optional generated thumbnail. |

### 1.2 Relationship Catalogue

| # | Relationship | Cardinality | Description |
|---|-------------|-------------|-------------|
| R1 | USER — HOUSEHOLD (via HOUSEHOLD_USER) | M:N | A user can join many households; a household has many members (with roles). |
| R2 | USER — HOUSEHOLD (`current_household_id`) | M:1 | Each user has at most one active household (nullable current_household_id). |
| R3 | HOUSEHOLD — PET | 1:M | A pet belongs to exactly one household. |
| R4 | PET — CARE_TASK | 1:M | A pet has many scheduled care tasks. |
| R5 | USER — CARE_TASK (`assigned_user_id`) | 1:M | A member may be assigned many tasks; a task has at most one assignee. |
| R6 | USER — CARE_TASK (`completed_by`) | 1:M | A member completes many tasks; completed_by is nullable, including after account deletion. |
| R7 | PET — FEEDING_LOG | 1:M | Every feeding entry refers to one pet. |
| R8 | USER — FEEDING_LOG | 1:M | Every feeding entry records who fed the pet. |
| R9 | PET — MEDICAL_RECORD | 1:M | A pet has many filed medical records. |
| R10 | ACHIEVEMENT — USER_ACHIEVEMENT | 1:M | An achievement can be unlocked many times (once per user per household). |
| R11 | USER — USER_ACHIEVEMENT | 1:M | A user unlocks many achievements. |
| R12 | HOUSEHOLD — USER_ACHIEVEMENT | 1:M | Unlocks are scoped per household. |
| R13 | USER — XP_EVENT | 1:M | A user earns many XP events. |
| R14 | HOUSEHOLD — XP_EVENT | 1:M | XP events are scoped per household. |
| R15 | USER — NOTIFICATION_PREFERENCE | 1:1 | Each user has at most one preferences row (unique user_id). |
| R16 | USER — DEVICE_TOKEN | 1:M | A user registers many devices. |
| R17 | USER — APP_NOTIFICATION | 1:M | A user receives many notifications. |
| R18 | USER — ASSISTANT_CONVERSATION | 1:M | A user owns many Paw AI threads. |
| R19 | HOUSEHOLD — ASSISTANT_CONVERSATION | 1:M | Threads are scoped to a household's pets/context. |
| R20 | ASSISTANT_CONVERSATION — ASSISTANT_MESSAGE | 1:M | A thread contains many messages. |
| R21 | PET / PET_PHOTO | 1:M | A pet has zero or more gallery photos; each photo belongs to one pet. |

### 1.3 Entity Attribute Catalog

| Entity | Attribute | Type | Key / Constraint |
|--------|-----------|------|------------------|
| **USER** | id | bigint | PK |
| | name | varchar | required |
| | email | varchar | required, UNIQUE |
| | password | varchar | nullable (Google-only users) |
| | google_id | varchar | nullable, UNIQUE |
| | avatar / avatar_photo / cover_photo | varchar | avatar symbol and nullable photo storage paths; *_url fields are derived API values |
| | current_household_id | bigint | FK → HOUSEHOLD, nullable |
| | email_verified_at | timestamp | nullable (OTP-gated) |
| | timezone | varchar(64) | nullable (streak day boundaries) |
| **HOUSEHOLD** | id | bigint | PK |
| | name | varchar | required |
| | emoji | varchar | default '🏡' |
| **HOUSEHOLD_USER** | id | bigint | PK |
| | household_id | bigint | FK → HOUSEHOLD |
| | user_id | bigint | FK → USER |
| | role | varchar | owner / caregiver / helper (default caregiver); UNIQUE(household_id, user_id) |
| **PET** | id | bigint | PK |
| | household_id | bigint | FK → HOUSEHOLD |
| | name / species / breed | varchar | species default 'dog' |
| | birthdate | date | nullable (drives age_label) |
| | weight | decimal(6,2) | nullable |
| | allergies / medications / conditions | varchar | health notes |
| | photo | varchar | storage path |
| **CARE_TASK** | id | bigint | PK |
| | pet_id | bigint | FK → PET |
| | assigned_user_id | bigint | FK → USER, nullable |
| | type | varchar | feeding / water / medication / grooming / cleaning / records |
| | title | varchar | defaults to type label |
| | due_at | timestamp | indexed |
| | auto_remind | boolean | default false |
| | completed_at / completed_by | timestamp / bigint | nullable; FK → USER |
| **FEEDING_LOG** | id | bigint | PK |
| | pet_id / user_id | bigint | FK → PET / FK → USER |
| | fed_at | timestamp | indexed (pet_id, fed_at) |
| **MEDICAL_RECORD** | id | bigint | PK |
| | pet_id | bigint | FK → PET |
| | type | varchar | vaccination / medication / document |
| | title | varchar | required |
| | date / next_due_date | date | next_due_date feeds "records due" |
| | vet_name / clinic_name | varchar(150) | OCR-assisted fields |
| | file_path / raw_text | varchar / text | scanned attachment + OCR output |
| **ACHIEVEMENT** | id | bigint | PK |
| | key | varchar | UNIQUE (e.g. `care_champion_2`) |
| | name / description / emoji | varchar | badge display data |
| **USER_ACHIEVEMENT** | id | bigint | PK |
| | household_id / user_id / achievement_id | bigint | FKs; UNIQUE(household_id, user_id, achievement_id) |
| | unlocked_at | timestamp | |
| **XP_EVENT** | id | bigint | PK |
| | household_id / user_id | bigint | FKs |
| | points | unsigned int | XP awarded |
| | reason | varchar | task_completed:{task_id}; quick feeding logs do not award XP |
| **NOTIFICATION_PREFERENCE** | id | bigint | PK |
| | user_id | bigint | FK → USER, UNIQUE |
| | feeding / medication / weekly_summary | boolean | toggles |
| **DEVICE_TOKEN** | id | bigint | PK |
| | user_id | bigint | FK → USER |
| | token | varchar | UNIQUE (Expo push token) |
| | platform | varchar | android / ios / web |
| **APP_NOTIFICATION** | id | bigint | PK |
| | user_id / key | bigint / varchar(64) | FK → USER; nullable indexed grouping key (not UNIQUE) |
| | title / body | varchar | display text |
| | data | json | deep-link payload |
| | read_at | timestamp | nullable |
| **ASSISTANT_CONVERSATION** | id | bigint | PK |
| | user_id / household_id | bigint | FKs |
| **ASSISTANT_MESSAGE** | id | bigint | PK |
| | assistant_conversation_id | bigint | FK to ASSISTANT_CONVERSATION |
| | role | varchar | user / assistant |
| | content | text | message body |
| | payload | json | proposed actions (e.g. schedule task) |

| **PET_PHOTO** | id / pet_id | bigint | PK / FK to PET (cascade delete) |
| | path / thumb_path | varchar | required original path / nullable thumbnail path |

*Derived profile URLs, pet care status/age labels, XP totals, levels, and streaks are computed values, not extra table columns. USER_ACHIEVEMENT uniqueness includes household_id, user_id, achievement_id. Infrastructure tables such as personal_access_tokens, cache/cache_locks, jobs/job_batches/failed_jobs and sessions are intentionally omitted from this domain ERD.*

*Note: household invites (`hh_invite:*`) and email OTP codes (`email_verify:*`) live in cache with TTL — transient, not persisted entities.*

---

## 2. ER Diagram

```mermaid
erDiagram
    USER ||--o{ HOUSEHOLD_USER : "joins as"
    HOUSEHOLD ||--o{ HOUSEHOLD_USER : "has member"
    USER }o--o| HOUSEHOLD : "active in"
    HOUSEHOLD ||--o{ PET : "owns"
    PET ||--o{ CARE_TASK : "needs"
    USER |o--o{ CARE_TASK : "assigned to"
    USER |o--o{ CARE_TASK : "completed by"
    PET ||--o{ FEEDING_LOG : "fed via"
    USER ||--o{ FEEDING_LOG : "logs"
    PET ||--o{ MEDICAL_RECORD : "has record"
    PET ||--o{ PET_PHOTO : "has gallery photo"
    ACHIEVEMENT ||--o{ USER_ACHIEVEMENT : "unlocked as"
    USER ||--o{ USER_ACHIEVEMENT : "earns"
    HOUSEHOLD ||--o{ USER_ACHIEVEMENT : "scopes"
    USER ||--o{ XP_EVENT : "earns"
    HOUSEHOLD ||--o{ XP_EVENT : "scopes"
    USER ||--o| NOTIFICATION_PREFERENCE : "configures"
    USER ||--o{ DEVICE_TOKEN : "registers"
    USER ||--o{ APP_NOTIFICATION : "receives"
    USER ||--o{ ASSISTANT_CONVERSATION : "starts"
    HOUSEHOLD ||--o{ ASSISTANT_CONVERSATION : "scopes"
    ASSISTANT_CONVERSATION ||--o{ ASSISTANT_MESSAGE : "contains"

    USER {
        bigint id PK
        varchar name
        varchar email UK
        varchar password "nullable"
        varchar google_id UK "nullable"
        varchar avatar
        varchar avatar_photo "nullable storage path"
        varchar cover_photo "nullable storage path"
        bigint current_household_id FK "nullable"
        timestamp email_verified_at
        varchar timezone
    }
    HOUSEHOLD {
        bigint id PK
        varchar name
        varchar emoji
    }
    HOUSEHOLD_USER {
        bigint id PK
        bigint household_id FK
        bigint user_id FK
        varchar role "owner|caregiver|helper"
    }
    PET {
        bigint id PK
        bigint household_id FK
        varchar name
        varchar species
        varchar breed
        date birthdate
        decimal weight
        varchar allergies
        varchar medications
        varchar conditions
        varchar photo
    }
    PET_PHOTO {
        bigint id PK
        bigint pet_id FK
        varchar path
        varchar thumb_path "nullable"
    }
    CARE_TASK {
        bigint id PK
        bigint pet_id FK
        bigint assigned_user_id FK "nullable"
        varchar type
        varchar title
        timestamp due_at
        boolean auto_remind
        timestamp completed_at "nullable"
        bigint completed_by FK "nullable"
    }
    FEEDING_LOG {
        bigint id PK
        bigint pet_id FK
        bigint user_id FK
        timestamp fed_at
    }
    MEDICAL_RECORD {
        bigint id PK
        bigint pet_id FK
        varchar type
        varchar title
        date date
        date next_due_date
        varchar vet_name
        varchar clinic_name
        varchar file_path
        text raw_text
    }
    ACHIEVEMENT {
        bigint id PK
        varchar key UK
        varchar name
        varchar description
        varchar emoji
    }
    USER_ACHIEVEMENT {
        bigint id PK
        bigint household_id FK
        bigint user_id FK
        bigint achievement_id FK
        timestamp unlocked_at
    }
    XP_EVENT {
        bigint id PK
        bigint household_id FK
        bigint user_id FK
        int points
        varchar reason
    }
    NOTIFICATION_PREFERENCE {
        bigint id PK
        bigint user_id FK "unique"
        boolean feeding
        boolean medication
        boolean weekly_summary
    }
    DEVICE_TOKEN {
        bigint id PK
        bigint user_id FK
        varchar token UK
        varchar platform
    }
    APP_NOTIFICATION {
        bigint id PK
        bigint user_id FK
        varchar key
        varchar title
        varchar body
        json data
        timestamp read_at
    }
    ASSISTANT_CONVERSATION {
        bigint id PK
        bigint user_id FK
        bigint household_id FK
    }
    ASSISTANT_MESSAGE {
        bigint id PK
        bigint assistant_conversation_id FK
        varchar role
        text content
        json payload
    }
```

---

## 3. Functional and Non-Functional Requirements

### 3.1 Functional Requirements

| ID | Requirement | Module |
|----|-------------|--------|
| FR-01 | Register with name, email, password and optional household name | Auth |
| FR-02 | Verify email via 6-digit OTP (15-min TTL, 60s resend cooldown) | Auth |
| FR-03 | Log in with email/password and "Continue with Google" (JWT + JWKS) | Auth |
| FR-04 | Reset password via emailed 6-digit code | Auth |
| FR-05 | Create/join/switch households; invite via code (email or QR, 24 h TTL, single-use, consent-based) | Household |
| FR-06 | Owner-only: add/invite members, remove members, role badges (owner/caregiver/helper) | Household |
| FR-07 | Add, edit, and delete pets with photo, breed, birthdate, weight, health notes; manage gallery photos | Pets |
| FR-08 | Create care tasks by type with optional custom name, assignee, due time, auto-remind and repeats; delete one task or future matching repeats | Care |
| FR-09 | Complete tasks (earns XP), view overdue/today/upcoming groups and history | Care |
| FR-10 | One-tap "Feed pet" quick log with duplicate-feed warning | Care |
| FR-11 | Calendar view of tasks per day with pending counts and task chips | Schedule |
| FR-12 | Scan medical documents → OCR extracts title/date/next-due/type; confirm & save | Scan |
| FR-13 | Add/view medical records with vet, clinic, file attachment | Records |
| FR-14 | XP progression (Level 1–1000, +100 XP step per level), level titles | Gamification |
| FR-15 | Daily care streak (≥3 tasks across morning/afternoon/evening, local timezone) | Gamification |
| FR-16 | Unlockable achievement badges; weekly goals; household teamwork stats | Gamification |
| FR-17 | Level-up / streak celebration overlays (once per milestone, persisted) | Gamification |
| FR-18 | Chat with Paw AI about pets, tasks and records; writes require user confirmation and server validation | Paw AI |
| FR-19 | Push + in-app notifications for reminders and household events | Notifications |
| FR-20 | Edit profile (name/avatar/cover photo), notification toggles, logout, delete account | Profile/Settings |
| FR-21 | View Privacy Policy and Terms of Service | Settings |

### 3.2 Non-Functional Requirements

| ID | Requirement | Category |
|----|-------------|----------|
| NFR-01 | Lazy tab mounting, disabled tab transition animation, shared-value animations on the UI thread | Performance |
| NFR-02 | Selected React Query data polls every 20 s; dashboard server cache lasts 15 s and is invalidated after relevant writes | Performance |
| NFR-03 | Ambient animation hooks support pausing when unfocused and reduced-motion preferences | Performance/Accessibility |
| NFR-04 | Sanctum bearer-token auth; passwords bcrypt-hashed; OTP codes cache-hashed | Security |
| NFR-05 | Google sign-in verified via JWKS (signature, iss, aud) — keys cached 1 h | Security |
| NFR-06 | Owner-only authorization enforced server-side for member add/remove | Security |
| NFR-07 | Invites expire in 24 h; OTP expires in 15 min; resend cooldown 60 s | Security |
| NFR-08 | FormRequests or controller validation enforce input rules; Resources and explicit JSON define responses | Security/Maintainability |
| NFR-09 | Warm consistent design system (Manrope, cream/terracotta/sage tokens, rounded cards, haptics) | Usability |
| NFR-10 | Shared skeleton, empty, error and retry components support loading and recovery states | Usability/Reliability |
| NFR-11 | Streak/day boundaries computed in the user's local timezone; DB stores UTC | Reliability |
| NFR-12 | Android, iOS and web from one Expo codebase | Portability |
| NFR-13 | Indexed query paths (due_at, pet+type+due, user+read_at); paginated lists | Scalability |
| NFR-14 | Pest covers API behavior; latest local run 2026-11-16: 204 backend tests / 1,178 assertions, 23 mobile tests and ESLint passed | Maintainability |
| NFR-15 | New records use local private storage and signed expiring URLs; pet/profile media uses the public disk | Security |

---

## 4. Class Diagram

Selected implemented classes; signatures abbreviated. Collection relationships
represent Eloquent relations. household_user is a pivot, not a HouseholdMember model.
Derived age/status/media URLs belong to API resources, not database columns.

```mermaid
classDiagram
    class User {
        +households() Collection
        +currentHousehold() Household
        +activeHousehold() Household
        +notificationPreference() NotificationPreference
        +effectiveTimezone() string
    }
    class Household {
        +members() Collection
        +pets() Collection
        +xpEvents() Collection
        +userAchievements() Collection
        +hasMember(User) bool
    }
    class Pet {
        +household() Household
        +feedingLogs() Collection
        +tasks() Collection
        +medicalRecords() Collection
        +photos() Collection
        +lastFeeding() FeedingLog
    }
    class PetPhoto {
        +string path
        +string thumb_path
        +pet() Pet
    }
    class CareTask {
        +string type
        +datetime due_at
        +datetime completed_at
        +pet() Pet
        +assignee() User
        +completer() User
    }
    class FeedingLog {
        +datetime fed_at
        +pet() Pet
        +user() User
    }
    class MedicalRecord {
        +string file_path
        +string raw_text
        +pet() Pet
    }
    class Achievement {
        +string key
        +string name
    }
    class UserAchievement {
        +datetime unlocked_at
        +achievement() Achievement
    }
    class XpEvent {
        +int points
        +string reason
    }
    class NotificationPreference {
        +bool feeding
        +bool medication
        +bool weekly_summary
    }
    class AssistantConversation {
        +messages() Collection
    }
    class AssistantMessage {
        +string role
        +string content
        +json payload
    }
    class TaskCompletionService {
        +complete(CareTask, User, string) array
    }
    class GamificationService {
        +awardTaskCompletion(CareTask, User, Household) XpEvent
        +xp(Household, User) int
        +level(int) array
        +streak(Household, string, User) int
        +evaluate(Household, User) void
    }
    class StreakCalculator {
        +fromConfig() StreakCalculator
        +days(iterable, string) array
        +qualifies(array) bool
        +streak(array, CarbonInterface, string) int
    }
    class FeedingService {
        +recentFeeding(Pet) FeedingLog
        +log(Pet, User, bool) array
    }
    class OcrService {
        +scan(UploadedFile) array
    }
    class OcrStructuringService {
        +structure(string) array
    }
    class AssistantService {
        +respond(User, string, int, array) array
    }
    class AssistantTools {
        +validate(string, array, User) array
        +execute(string, array, User) array
    }
    class GoogleTokenVerifier {
        +verify(string) array
    }
    class EmailVerificationService {
        +send(User, string) void
        +verify(User, string) void
    }
    User "0..*" -- "0..*" Household : household_user with role
    Household "1" -- "0..*" Pet : owns
    Pet "1" -- "0..*" PetPhoto : gallery
    Pet "1" -- "0..*" CareTask : schedules
    Pet "1" -- "0..*" FeedingLog : feedings
    Pet "1" -- "0..*" MedicalRecord : records
    User "1" -- "0..*" XpEvent : earns
    Household "1" -- "0..*" XpEvent : scopes
    User "1" -- "0..*" UserAchievement : unlocks
    Household "1" -- "0..*" UserAchievement : scopes
    Achievement "1" -- "0..*" UserAchievement : defines
    User "1" -- "0..1" NotificationPreference : configures
    User "1" -- "0..*" AssistantConversation : owns
    AssistantConversation "1" -- "0..*" AssistantMessage : contains
    TaskCompletionService ..> CareTask : claims completion
    TaskCompletionService ..> FeedingLog : feeding task only
    TaskCompletionService ..> GamificationService : awards XP
    GamificationService ..> StreakCalculator : computes streak
    FeedingService ..> FeedingLog : quick log
    OcrService ..> OcrStructuringService : optional structuring
    AssistantService ..> AssistantTools : confirmed writes
    AssistantTools ..> TaskCompletionService : complete task
    AssistantTools ..> FeedingService : log feeding
```

---

## 5. Context Diagram

```mermaid
flowchart TB
    OWNER["👤 PET OWNER<br/>(household owner)"]
    MEMBER["👤 HOUSEHOLD MEMBER<br/>(caregiver / helper)"]
    GOOGLE["🔐 GOOGLE<br/>identity provider"]
    OCR["📄 OCR.SPACE<br/>document reader"]
    EXPO["🔔 EXPO PUSH<br/>notification service"]
    MAIL["📧 SMTP PROVIDER<br/>email delivery"]

    SYS((0<br/>PETCARE+<br/>SYSTEM))

    OWNER -- "credentials, invites,<br/>tasks, records, photos" --> SYS
    MEMBER -- "credentials, tasks,<br/>feedings, chat prompts" --> SYS
    SYS -- "dashboards, reminders,<br/>XP & streaks, AI answers" --> OWNER
    SYS -- "dashboards, reminders,<br/>task updates" --> MEMBER

    SYS -- "fetch public signing keys" --> GOOGLE
    GOOGLE -- "JWKS (token verified locally)" --> SYS
    SYS -- "document image" --> OCR
    OCR -- "extracted text" --> SYS
    SYS -- "push payloads" --> EXPO
    EXPO -- "push tickets / request errors" --> SYS
    SYS -- "OTP + invite + reset emails" --> MAIL
    LLM["LLM provider: Groq / OpenAI-compatible"]
    SYS -- "pet context, chat / OCR text" --> LLM
    LLM -- "answers, tool proposals, structured fields" --> SYS
```

---

## 6. Data Flow Diagram (Level 1)

```mermaid
flowchart LR
    U["👤 USER<br/>(owner / member)"]

    P1((1.0<br/>Authenticate<br/>& Authorize))
    P2((2.0<br/>Manage Household<br/>& Members))
    P3((3.0<br/>Manage Pets<br/>& Feeding))
    P4((4.0<br/>Schedule &<br/>Complete Tasks))
    P5((5.0<br/>Scan & File<br/>Records))
    P6((6.0<br/>Compute XP, Streak<br/>& Badges))
    P7((7.0<br/>Paw AI<br/>Assistant))
    P8((8.0<br/>Notify &<br/>Remind))

    D1[("D1 · users,<br/>households, members")]
    D2[("D2 · pets, gallery, tasks,<br/>feeding logs")]
    D3[("D3 · medical<br/>records")]
    D4[("D4 · xp events,<br/>achievements")]
    D5[("D5 · notifications, preferences,<br/>devices, conversations/messages")]

    U -- "credentials / OTP / id_token" --> P1
    D1 -- "account data" --> P1
    P1 -- "account / verification updates" --> D1
    P1 -- "session token" --> U

    U -- "invites, roles, member actions" --> P2
    P2 --> D1
    D1 --> P2
    P2 -- "member list" --> U

    U -- "pet profiles, feed taps" --> P3
    P3 --> D2
    D2 --> P3
    P3 -- "pet cards, last-fed" --> U

    U -- "new tasks, mark done" --> P4
    P4 --> D2
    D2 --> P4
    P4 -- "task lists, calendar" --> U
    P4 -- "completion" --> P6

    U -- "scan image, record form" --> P5
    P5 -- "image" --> OCR2["📄 OCR.SPACE"]
    OCR2 -- "extracted text" --> P5
    P5 --> D3
    D3 --> P5
    P5 -- "record list / suggestions" --> U

    P6 --> D4
    D4 --> P6
    D2 -- "completed tasks / feeding counts" --> P6
    D3 -- "record counts" --> P6
    P6 -- "level, streak, badges" --> U
    P3 -- "evaluate badges" --> P6
    P5 -- "evaluate badges" --> P6

    U -- "chat prompt" --> P7
    D2 -- "pet / task context" --> P7
    D3 -- "record context" --> P7
    P7 -- "confirmed task actions" --> P4
    P7 -- "confirmed pet / feeding actions" --> P3
    P7 -- "confirmed medical notes" --> P5
    P7 -- "save messages" --> D5
    D5 -- "owned conversation history" --> P7
    P7 -- "answer + actions" --> U

    D2 -- "due tasks" --> P8
    D1 -- "members" --> P8
    P2 -- "household events" --> P8
    P8 --> D5
    D5 --> P8
    P8 -- "in-app alerts" --> U
    EXPO2 -- "device push" --> U
    U -- "approve or reject write" --> P7
    P7 -- "messages / tools" --> LLM2["LLM provider"]
    LLM2 -- "answers / tool proposals" --> P7
    P5 -- "optional OCR text structuring" --> LLM2
    LLM2 -- "structured fields" --> P5
    P1 -- "JWKS request" --> GOOGLE2["Google"]
    GOOGLE2 -- "public keys" --> P1
    P1 -- "OTP / reset email" --> MAIL2["SMTP provider"]
    P2 -- "invite email" --> MAIL2
    P8 -- "push payloads" --> EXPO2["Expo Push"]
    EXPO2 -- "push tickets" --> P8

```

---

## 7. Activity Diagram - Log in and complete a care task

Paths show successful responses and common validation failures. A quick feeding
log is distinct from completing a feeding task. Email verification is an app
navigation gate; not every authenticated backend route requires verified email.

```mermaid
flowchart TB
    subgraph USER[Pet Parent]
        START([Open app])
        LOGIN[Enter email/password or choose Google]
        OTP[Enter email code or request resend]
        HOME[View Home]
        DONE[Tap Mark done]
        RESULT[See updated task and milestone overlay if applicable]
    end
    subgraph APP[Mobile App]
        BOOT{Stored session accepted?}
        AUTH[Submit login or Google ID token]
        VERIFIED{Email verified?}
        VERIFY[Submit code / resend after cooldown]
        FETCH[Fetch dashboard]
        COMPLETE[POST task completion]
        REFRESH[Refresh task/dashboard/rewards queries]
        MILESTONE[Compare stats with persisted milestone state]
        ERROR[Show error / retry]
    end
    subgraph API[Laravel API]
        CHECK{Credentials valid or Google token verifies locally?}
        ISSUE[Return Sanctum token and user]
        CODE{Code valid, unexpired and within attempt budget?}
        EMAIL[Mark email verified]
        ACCESS{Authenticated and authorized for task?}
        DUE{Uncompleted task scheduled after local today?}
        CLAIM{Atomic update claims uncompleted task?}
        LOG[Create feeding log if feeding task]
        XP[Award capped XP and evaluate badges]
        INVALIDATE[Invalidate household dashboard cache]
        REPLY[Return task and xp_awarded]
    end
    START --> BOOT
    BOOT -->|no| LOGIN
    LOGIN --> AUTH --> CHECK
    CHECK -->|invalid| ERROR
    ERROR --> LOGIN
    CHECK -->|valid| ISSUE --> VERIFIED
    BOOT -->|yes| VERIFIED
    VERIFIED -->|no| OTP --> VERIFY --> CODE
    CODE -->|no| OTP
    CODE -->|yes| EMAIL --> FETCH
    VERIFIED -->|yes| FETCH
    FETCH --> HOME --> DONE --> COMPLETE --> ACCESS
    ACCESS -->|no| DENY[401 / 403]
    DENY --> ERROR
    ACCESS -->|yes| DUE
    DUE -->|yes| FUTURE[422: task is not due]
    FUTURE --> REFRESH
    DUE -->|no| CLAIM
    CLAIM -->|already completed| REPLY
    CLAIM -->|claimed| LOG --> XP --> INVALIDATE --> REPLY
    REPLY --> REFRESH --> MILESTONE --> RESULT
```

---

## 8. Use Case Diagram

```mermaid
flowchart LR
    OWNER(["👤 Pet Owner"])
    MEMBER(["👤 Household Member"])
    GSYS(["🔐 Google"])
    OSYS(["📄 OCR.space"])
    PSYS(["🔔 Expo Push"])

    subgraph SYS["PetCare+ System"]
        UC1(("Register /<br/>Log In"))
        UC2(("Verify email<br/>(OTP)"))
        UC3(("Reset password"))
        UC4(("Manage pets"))
        UC5(("Create & complete<br/>care tasks"))
        UC6(("Log feeding"))
        UC7(("View schedule<br/>calendar"))
        UC8(("Scan & file<br/>medical records"))
        UC9(("Chat with<br/>Paw AI"))
        UC10(("View rewards,<br/>XP, streak, badges"))
        UC11(("Manage profile<br/>& settings"))
        UC12(("Invite / add /<br/>remove members"))
        UC13(("Switch / manage<br/>household"))
        UC14(("Receive reminders<br/>& notifications"))
    end

    MEMBER --- UC1
    MEMBER --- UC2
    MEMBER --- UC3
    MEMBER --- UC4
    MEMBER --- UC5
    MEMBER --- UC6
    MEMBER --- UC7
    MEMBER --- UC8
    MEMBER --- UC9
    MEMBER --- UC10
    MEMBER --- UC11
    MEMBER --- UC13
    MEMBER --- UC14

    OWNER --- UC1
    OWNER --- UC2
    OWNER --- UC3
    OWNER --- UC4
    OWNER --- UC5
    OWNER --- UC6
    OWNER --- UC7
    OWNER --- UC8
    OWNER --- UC9
    OWNER --- UC10
    OWNER --- UC11
    OWNER --- UC12
    OWNER --- UC13
    OWNER --- UC14

    GSYS --- UC1
    OSYS --- UC8
    PSYS --- UC14

```

*Quick feeding logs can satisfy feeding badges but do not directly award XP or count as completed tasks for streaks. Google sign-in is an alternative login path. Mermaid flowcharts approximate use-case notation.*

*Generalization: Pet Owner is a Household Member with extra rights — everything a member can do, plus member management (UC-12) and household administration.*

---

## 9. Sequence Diagram - Complete a care task

API paths below are relative to /api (also available under /api/v1).
The completion response does not contain level/streak stats and does not send a
task-done push notification. The app reads refreshed stats for celebrations.

```mermaid
sequenceDiagram
    actor U as Pet Parent
    participant APP as Mobile App
    participant API as Laravel API / TaskController
    participant SVC as TaskCompletionService
    participant GAME as GamificationService
    participant DB as Database
    participant CACHE as Dashboard Cache

    U->>APP: Tap Mark done
    APP->>APP: Optimistic task update
    APP->>API: POST /tasks/{id}/complete with bearer token
    API->>API: Authenticate, authorize update and resolve timezone
    Note over API,SVC: Unauthorized requests stop with 401 or 403
    API->>SVC: complete(task, user, timezone)
    alt Uncompleted task is scheduled after local today
        SVC-->>API: ok=false, not_due_until
        API-->>APP: 422 with due-date message
        APP->>APP: Roll back / refetch and show error
    else Eligible or already completed
        SVC->>DB: UPDATE task WHERE completed_at IS NULL
        DB-->>SVC: Affected row count
        alt Already claimed / completed
            SVC-->>API: ok=true, claimed=false, xp=null
        else Newly claimed
            SVC->>DB: Reload completed task
            opt Feeding task
                SVC->>DB: INSERT feeding_logs
            end
            SVC->>GAME: awardTaskCompletion(task, user, household)
            GAME->>GAME: Apply daily XP ceiling
            GAME->>DB: INSERT xp_events
            GAME->>DB: Read care history and evaluate achievements
            GAME->>DB: firstOrCreate qualifying user_achievements
            GAME-->>SVC: XpEvent
            SVC->>CACHE: Invalidate household dashboard entries
            SVC-->>API: ok=true, claimed=true, xp=event
        end
        API-->>APP: 200 with task and xp_awarded
        APP->>APP: Refresh task/dashboard/rewards queries
        APP->>API: GET /dashboard and reward data as needed
        API-->>APP: Updated stats
        APP->>APP: Compare with persisted milestone state
        opt New level / streak milestone
            APP-->>U: Celebration overlay
        end
        APP-->>U: Updated task and care stats
    end
```

## 9b. Sequence Diagram - Scan a medical record

LLM structuring is optional; rule-based suggestions remain available if the
provider is unconfigured or fails. Scanning proposes fields; saving is explicit.

```mermaid
sequenceDiagram
    actor U as Pet Parent
    participant APP as Scan Screen
    participant API as MedicalRecordController
    participant OCR as OcrService
    participant EXT as OCR.space
    participant STRUCT as OcrStructuringService
    participant LLM as Configured LLM Provider
    participant FILES as Local Private Storage
    participant DB as Database

    U->>APP: Pick pet and photograph/select document
    APP->>API: POST /pets/{pet}/records/ocr with file
    API->>API: Authenticate, require verified email, authorize and validate
    API->>OCR: scan(file)
    OCR->>EXT: Prepared document parse request
    EXT-->>OCR: Raw text
    OCR->>OCR: Rule-based field suggestions
    OCR->>STRUCT: structure(raw text)
    opt LLM key configured and provider succeeds
        STRUCT->>LLM: Request structured veterinary fields
        LLM-->>STRUCT: Structured record
    end
    STRUCT-->>OCR: Structured record or null
    OCR->>OCR: Merge optional fields with fallback suggestions
    OCR-->>API: raw_text and suggestions
    API-->>APP: Suggestions JSON
    APP-->>U: Editable record form
    U->>APP: Review, edit and save
    APP->>API: POST /pets/{pet}/records with fields and file
    API->>API: Authorize and validate save request
    API->>FILES: Store attachment under records/{pet_id}
    FILES-->>API: Private file path
    API->>DB: INSERT medical_records
    API->>DB: Evaluate record-related achievements
    API-->>APP: MedicalRecordResource
    APP-->>U: Saved confirmation
```

---

Diagrams use Mermaid. Sources: backend migrations, models, controllers, services,
and mobile navigation/theme. Logical views omit infrastructure and routine
implementation details; the class diagram is not an exhaustive class inventory.
