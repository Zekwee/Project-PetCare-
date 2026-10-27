# PetCare+ — System Analysis & Design

Mobile pet-care management app: Expo React Native client + Laravel API backend. Households of pet owners share pets, care tasks, feeding logs, medical records, and a gamified XP/streak reward system.

---

## 1. Data Modeling

### 1.1 Entity Identification

| # | Entity | Description |
|---|--------|-------------|
| 1 | **USER** | A registered pet parent. Signs in with email + OTP verification or Google. Owns profile, XP, streak, and notification settings. |
| 2 | **HOUSEHOLD** | A shared care space that groups members and pets (e.g. "coca's home"). |
| 3 | **HOUSEHOLD_USER** | Membership pivot — binds a user to a household with a role (`owner`, `caregiver`, `helper`). |
| 4 | **PET** | An animal belonging to one household (dog/cat/other), with breed, birthdate, weight, health notes, and photo. |
| 5 | **CARE_TASK** | A scheduled care item for a pet (feeding, water, medication, grooming, cleaning). May be assigned to a member; earns XP when completed. |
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

### 1.2 Relationship Catalogue

| # | Relationship | Cardinality | Description |
|---|-------------|-------------|-------------|
| R1 | USER — HOUSEHOLD (via HOUSEHOLD_USER) | M:N | A user can join many households; a household has many members (with roles). |
| R2 | USER — HOUSEHOLD (`current_household_id`) | M:1 | Each user has one active household at a time. |
| R3 | HOUSEHOLD — PET | 1:M | A pet belongs to exactly one household. |
| R4 | PET — CARE_TASK | 1:M | A pet has many scheduled care tasks. |
| R5 | USER — CARE_TASK (`assigned_user_id`) | 1:M | A member may be assigned many tasks; a task has at most one assignee. |
| R6 | USER — CARE_TASK (`completed_by`) | 1:M | A member completes many tasks; each completion credits one user. |
| R7 | PET — FEEDING_LOG | 1:M | Every feeding entry refers to one pet. |
| R8 | USER — FEEDING_LOG | 1:M | Every feeding entry records who fed the pet. |
| R9 | PET — MEDICAL_RECORD | 1:M | A pet has many filed medical records. |
| R10 | ACHIEVEMENT — USER_ACHIEVEMENT | 1:M | An achievement can be unlocked many times (once per household). |
| R11 | USER — USER_ACHIEVEMENT | 1:M | A user unlocks many achievements. |
| R12 | HOUSEHOLD — USER_ACHIEVEMENT | 1:M | Unlocks are scoped per household. |
| R13 | USER — XP_EVENT | 1:M | A user earns many XP events. |
| R14 | HOUSEHOLD — XP_EVENT | 1:M | XP events are scoped per household. |
| R15 | USER — NOTIFICATION_PREFERENCE | 1:1 | Each user has one preferences row. |
| R16 | USER — DEVICE_TOKEN | 1:M | A user registers many devices. |
| R17 | USER — APP_NOTIFICATION | 1:M | A user receives many notifications. |
| R18 | USER — ASSISTANT_CONVERSATION | 1:M | A user owns many Paw AI threads. |
| R19 | HOUSEHOLD — ASSISTANT_CONVERSATION | 1:M | Threads are scoped to a household's pets/context. |
| R20 | ASSISTANT_CONVERSATION — ASSISTANT_MESSAGE | 1:M | A thread contains many messages. |

### 1.3 Entity Attribute Catalog

| Entity | Attribute | Type | Key / Constraint |
|--------|-----------|------|------------------|
| **USER** | id | bigint | PK |
| | name | varchar | required |
| | email | varchar | required, UNIQUE |
| | password | varchar | nullable (Google-only users) |
| | google_id | varchar | nullable, UNIQUE |
| | avatar / avatar_photo_url / cover_photo_url | varchar | optional profile media |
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
| | key | varchar | UNIQUE (e.g. `streak_3`) |
| | name / description / emoji | varchar | badge display data |
| **USER_ACHIEVEMENT** | id | bigint | PK |
| | household_id / user_id / achievement_id | bigint | FKs; UNIQUE(household_id, achievement_id) |
| | unlocked_at | timestamp | |
| **XP_EVENT** | id | bigint | PK |
| | household_id / user_id | bigint | FKs |
| | points | unsigned int | XP awarded |
| | reason | varchar | e.g. task_complete, feeding |
| **NOTIFICATION_PREFERENCE** | id | bigint | PK |
| | user_id | bigint | FK → USER, UNIQUE |
| | feeding / medication / weekly_summary | boolean | toggles |
| **DEVICE_TOKEN** | id | bigint | PK |
| | user_id | bigint | FK → USER |
| | token | varchar | UNIQUE (Expo push token) |
| | platform | varchar | android / ios / web |
| **APP_NOTIFICATION** | id | bigint | PK |
| | user_id / key | bigint / varchar(64) | FK → USER; de-dup key |
| | title / body | varchar | display text |
| | data | json | deep-link payload |
| | read_at | timestamp | nullable |
| **ASSISTANT_CONVERSATION** | id | bigint | PK |
| | user_id / household_id | bigint | FKs |
| **ASSISTANT_MESSAGE** | id | bigint | PK |
| | assistant_conversation_id | bigint | FK |
| | role | varchar | user / assistant |
| | content | text | message body |
| | payload | json | proposed actions (e.g. schedule task) |

*Note: household invites (`hh_invite:*`) and email OTP codes (`email_verify:*`) live in cache with TTL — transient, not persisted entities.*

---

## 2. ER Diagram

```mermaid
erDiagram
    USER ||--o{ HOUSEHOLD_USER : "joins as"
    HOUSEHOLD ||--o{ HOUSEHOLD_USER : "has member"
    USER }o--|| HOUSEHOLD : "active in"
    HOUSEHOLD ||--o{ PET : "owns"
    PET ||--o{ CARE_TASK : "needs"
    USER |o--o{ CARE_TASK : "assigned to"
    USER |o--o{ CARE_TASK : "completed by"
    PET ||--o{ FEEDING_LOG : "fed via"
    USER ||--o{ FEEDING_LOG : "logs"
    PET ||--o{ MEDICAL_RECORD : "has record"
    ACHIEVEMENT ||--o{ USER_ACHIEVEMENT : "unlocked as"
    USER ||--o{ USER_ACHIEVEMENT : "earns"
    HOUSEHOLD ||--o{ USER_ACHIEVEMENT : "scopes"
    USER ||--o{ XP_EVENT : "earns"
    HOUSEHOLD ||--o{ XP_EVENT : "scopes"
    USER ||--|| NOTIFICATION_PREFERENCE : "configures"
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
        varchar avatar_photo_url
        varchar cover_photo_url
        bigint current_household_id FK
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
| FR-05 | Create/join/switch households; invite via code (email or QR, 24 h TTL, consent-based) | Household |
| FR-06 | Owner-only: add/invite members, remove members, role badges (owner/caregiver/helper) | Household |
| FR-07 | Add, edit, and delete pets with photo, breed, birthdate, weight, health notes | Pets |
| FR-08 | Create care tasks by type with optional custom name, assignee, due time, auto-remind | Care |
| FR-09 | Complete tasks (earns XP), view overdue/today/upcoming groups and history | Care |
| FR-10 | One-tap "Feed pet" quick log with duplicate-feed warning | Care |
| FR-11 | Calendar view of tasks per day with pending counts and task chips | Schedule |
| FR-12 | Scan medical documents → OCR extracts title/date/next-due/type; confirm & save | Scan |
| FR-13 | Add/view medical records with vet, clinic, file attachment | Records |
| FR-14 | XP progression (Level 1–1000, +100 XP step per level), level titles | Gamification |
| FR-15 | Daily care streak (≥3 tasks across morning/afternoon/evening, local timezone) | Gamification |
| FR-16 | Unlockable achievement badges; weekly goals; household teamwork stats | Gamification |
| FR-17 | Level-up / streak celebration overlays (once per milestone, persisted) | Gamification |
| FR-18 | Chat with Paw AI about pets, tasks and records; AI can propose actions | Paw AI |
| FR-19 | Push + in-app notifications for reminders and household events | Notifications |
| FR-20 | Edit profile (name/avatar/cover photo), notification toggles, logout, delete account | Profile/Settings |
| FR-21 | View Privacy Policy and Terms of Service | Settings |

### 3.2 Non-Functional Requirements

| ID | Requirement | Category |
|----|-------------|----------|
| NFR-01 | Tab switches feel instant: frozen unfocused tabs, deferred first render, shared-value animations on the UI thread | Performance |
| NFR-02 | Dashboard/care data cached and polled (React Query ~20 s) without blocking the UI thread | Performance |
| NFR-03 | Idle animation loops pause when Home loses focus or on reduced-motion/low-RAM devices | Performance/Accessibility |
| NFR-04 | Sanctum bearer-token auth; passwords bcrypt-hashed; OTP codes cache-hashed | Security |
| NFR-05 | Google sign-in verified via JWKS (signature, iss, aud) — keys cached 1 h | Security |
| NFR-06 | Owner-only authorization enforced server-side for member add/remove | Security |
| NFR-07 | Invites expire in 24 h; OTP expires in 15 min; resend cooldown 60 s | Security |
| NFR-08 | Input validated via FormRequests; resources shape every API response | Security/Maintainability |
| NFR-09 | Warm consistent design system (Nunito, cream/orange/sage tokens, rounded cards, haptics) | Usability |
| NFR-10 | Skeleton screens, empty states, error states with retry on every list | Usability/Reliability |
| NFR-11 | Streak/day boundaries computed in the user's local timezone; DB stores UTC | Reliability |
| NFR-12 | Android, iOS and web from one Expo codebase | Portability |
| NFR-13 | Indexed query paths (due_at, pet+type+due, user+read_at); paginated lists | Scalability |
| NFR-14 | Pest feature tests cover API behavior (130+ assertions); ESLint clean | Maintainability |
| NFR-15 | Private files (records) on private storage; public media on public disk | Security |

---

## 4. Class Diagram

```mermaid
classDiagram
    class User {
        -int id
        +string name
        +string email
        -string password
        -string googleId
        +string avatar
        +string timezone
        +bool emailVerified
        +currentHousehold() Household
        +households() Household[]
        +xpEvents() XpEvent[]
        +achievements() UserAchievement[]
        +notify(Notification)
    }

    class Household {
        -int id
        +string name
        +string emoji
        +members() User[]
        +pets() Pet[]
        +owner() User
    }

    class HouseholdMember {
        +User user
        +Household household
        +Role role
        +isOwner() bool
    }

    class Pet {
        -int id
        +string name
        +Species species
        +string breed
        +date birthdate
        +decimal weight
        +string healthNotes
        +ageLabel() string
        +status() StatusPill
        +lastFeeding() FeedingLog
        +tasks() CareTask[]
        +medicalRecords() MedicalRecord[]
    }

    class CareTask {
        -int id
        +TaskType type
        +string title
        +timestamp dueAt
        +bool autoRemind
        -timestamp completedAt
        +isOverdue() bool
        +complete(User) XpEvent
        +assignTo(User)
    }

    class FeedingLog {
        -int id
        +timestamp fedAt
        +fedBy() User
    }

    class MedicalRecord {
        -int id
        +RecordType type
        +string title
        +date date
        +date nextDueDate
        +string vetName
        +string clinicName
        +string filePath
        +bool dueSoon() bool
    }

    class Achievement {
        +string key
        +string name
        +string description
        +string emoji
    }

    class XpEvent {
        +int points
        +string reason
    }

    class NotificationPreference {
        +bool feeding
        +bool medication
        +bool weeklySummary
    }

    class AssistantConversation {
        +messages() AssistantMessage[]
        +send(string) AssistantMessage
    }

    class GamificationService {
        +awardXp(User, int, string) XpEvent
        +level(int xp) LevelInfo
        +currentLevelXp(int) int
        +nextLevelXp(int) int
        +checkAchievements(User, Household) Achievement[]
    }

    class StreakCalculator {
        +streak(Household, timezone) int
        -qualifyingDays(tasks) date[]
        -coversPeriods(day) bool
    }

    class OcrService {
        +extract(image) OcrResult
        -suggestFields(rawText) Suggestions
    }

    class GoogleTokenVerifier {
        +verify(idToken) GoogleIdentity
        -jwks() KeySet
    }

    class EmailVerificationService {
        +sendCode(User)
        +verify(User, code) bool
        -cooldownRemaining(User) int
    }

    User "1" *-- "0..*" HouseholdMember : belongs
    Household "1" *-- "0..*" HouseholdMember : contains
    Household "1" *-- "0..*" Pet : owns
    Pet "1" *-- "0..*" CareTask : schedules
    Pet "1" *-- "0..*" FeedingLog : fed by
    Pet "1" *-- "0..*" MedicalRecord : files
    User "1" *-- "0..*" XpEvent : earns
    User "1" *-- "0..1" NotificationPreference : sets
    User "1" *-- "0..*" AssistantConversation : chats
    GamificationService ..> XpEvent : creates
    GamificationService ..> CareTask : rewards
    StreakCalculator ..> CareTask : reads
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
    MAIL["📧 GMAIL SMTP<br/>email delivery"]

    SYS((0<br/>PETCARE+<br/>SYSTEM))

    OWNER -- "credentials, invites,<br/>tasks, records, photos" --> SYS
    MEMBER -- "credentials, tasks,<br/>feedings, chat prompts" --> SYS
    SYS -- "dashboards, reminders,<br/>XP & streaks, AI answers" --> OWNER
    SYS -- "dashboards, reminders,<br/>task updates" --> MEMBER

    SYS -- "id_token" --> GOOGLE
    GOOGLE -- "JWKS / verified identity" --> SYS
    SYS -- "document image" --> OCR
    OCR -- "extracted fields" --> SYS
    SYS -- "push payloads" --> EXPO
    EXPO -- "delivery receipts" --> SYS
    SYS -- "OTP + invite + reset emails" --> MAIL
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
    D2[("D2 · pets, tasks,<br/>feeding logs")]
    D3[("D3 · medical<br/>records")]
    D4[("D4 · xp events,<br/>achievements")]
    D5[("D5 · notifications,<br/>chat messages")]

    U -- "credentials / OTP / id_token" --> P1
    P1 -- "validated user" --> D1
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
    P5 -- "records due" --> P4

    P6 --> D4
    D4 --> P6
    P6 --> D2
    D2 --> P6
    P6 -- "level, streak, badges" --> U
    P6 -- "milestones" --> P8

    U -- "chat prompt" --> P7
    P7 --> D2
    D2 --> P7
    P7 --> D3
    D3 --> P7
    P7 --> D5
    P7 -- "answer + actions" --> U

    P4 -- "due tasks" --> P8
    P8 --> D5
    D5 --> P8
    P8 -- "push + in-app alerts" --> U
```

---

## 7. Activity Diagram — "Log in & complete a care task"

```mermaid
flowchart TB
    subgraph OWNER["🧑 Pet Parent"]
        A1(["●"]) --> A2[Open app]
        A2 --> A3["Enter email + password<br/>or Continue with Google"]
        A3 --> A10[Open Home]
        A10 --> A11["Tap task → Mark done"]
        A11 --> A12["See confetti / level-up<br/>popup if milestone hit"]
        A12 --> A13(["◉"])
    end

    subgraph APP["📱 PetCare+ App"]
        A3 --> B1{Token<br/>valid?}
        B1 -->|no stored session| B2["Show Auth form"]
        B2 --> B3["POST /auth/login<br/>or /auth/google"]
        B3 --> B4{Email<br/>verified?}
        B4 -->|no| B5["Show Verify Email<br/>enter 6-digit code"]
        B5 --> B6["Resend code<br/>after 60s cooldown"]
        B6 --> B5
        B1 -->|yes| B7["Fetch dashboard"]
        B4 -->|yes| B7
        B7 --> A10
        A11 --> B8["POST /tasks/&#123;id&#125;/complete"]
        B8 --> B9["Refresh dashboard +<br/>milestone store"]
        B9 --> A12
    end

    subgraph API["☁️ Laravel API"]
        B3 --> C1{"Credentials<br/>+ Google JWKS ok?"}
        C1 -->|invalid| C2["401 → error<br/>back to form"]
        C1 -->|valid| C3["Issue Sanctum token<br/>+ user payload"]
        C2 -.-> B2
        C3 --> B4
        B5 --> C4{"Code matches +<br/>within 15 min?"}
        C4 -->|no| C5["422 → show error"]
        C5 -.-> B5
        C4 -->|yes| C6["Mark email_verified_at"]
        C6 --> B7
        B8 --> C7["Set completed_at +<br/>completed_by"]
        C7 --> C8["Award XP event"]
        C8 --> C9{New level or<br/>streak?}
        C9 -->|yes| C10["Unlock badge /<br/>queue celebration"]
        C9 -->|no| C11["Return updated stats"]
        C10 --> C11
        C11 --> B9
    end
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

    UC1 -.->|"«include» Google sign-in"| GSYS
    UC8 -.->|"«include» image → fields"| OSYS
    UC14 -.->|"«include» push delivery"| PSYS

    UC5 -.->|"«include» earn XP/streak"| UC10
    UC6 -.->|"«include» earn XP/streak"| UC10
```

*Generalization: Pet Owner is a Household Member with extra rights — everything a member can do, plus member management (UC-12) and household administration.*

---

## 9. Sequence Diagram — "Complete care task (with level-up)"

```mermaid
sequenceDiagram
    actor U as 👤 Pet Parent
    participant APP as 📱 Mobile App
    participant API as ☁️ Laravel API
    participant TASK as TaskController
    participant GAME as GamificationService
    participant DB as 🗄️ Database
    participant PUSH as 🔔 Push Service

    U->>APP: Tap "Mark done" on task
    activate APP
    APP->>API: POST /tasks/{id}/complete (Bearer token)
    activate API
    API->>TASK: authorize + route
    activate TASK
    TASK->>DB: UPDATE care_tasks SET completed_at, completed_by
    activate DB
    DB-->>TASK: task saved
    deactivate DB
    TASK->>GAME: awardXp(user, points, "task_complete")
    activate GAME
    GAME->>DB: INSERT xp_events
    GAME->>GAME: level(xp) — recompute level
    alt level increased
        GAME->>DB: check achievements → INSERT user_achievements
        GAME-->>TASK: { xp, level up!, newAchievements[] }
    else no level change
        GAME-->>TASK: { xp, same level }
    end
    deactivate GAME
    TASK->>GAME: streak check (StreakCalculator)
    GAME-->>TASK: streakDays
    TASK-->>API: CareTaskResource + gamification payload
    deactivate TASK
    API-->>APP: 200 OK { task, xp, streak, level }
    deactivate API
    APP->>APP: invalidate dashboard cache
    alt milestone detected
        APP->>U: 🎉 Celebration overlay (level-up / streak)
    end
    APP-->>U: Task checked off + updated stats
    deactivate APP
    API->>PUSH: notify household members (task done)
    PUSH-->>U: reminder cleared ✓
```

## 9b. Sequence Diagram — "Scan a medical record"

```mermaid
sequenceDiagram
    actor U as 👤 Pet Parent
    participant APP as 📱 Scan Screen
    participant API as ☁️ MedicalRecordController
    participant OCR as 📄 OcrService
    participant EXT as 🌐 OCR.space
    participant DB as 🗄️ Database

    U->>APP: Pick pet → tap "Scan Document" → take photo
    APP->>API: POST /pets/{pet}/records/ocr (image)
    activate API
    API->>OCR: extract(image)
    activate OCR
    OCR->>EXT: Engine 2 parse request
    EXT-->>OCR: raw text
    OCR->>OCR: suggestFields → {title, date, next_due, type}
    OCR-->>API: {raw_text, suggestions}
    deactivate OCR
    API-->>APP: suggestions JSON
    deactivate API
    APP->>U: BottomSheet pre-filled (title/date/vet/clinic)
    U->>APP: Edit if needed → "Save to Buddy"
    APP->>API: POST /pets/{pet}/records (fields + file)
    API->>DB: INSERT medical_records (+ raw_text, file_path)
    DB-->>API: record saved
    API-->>APP: MedicalRecordResource
    APP-->>U: "Saved to Buddy" ✓
```

---

*Generated for PetCare+ — diagrams use Mermaid (Markdown Preview Mermaid Support) based on the actual Laravel schema and app screens.*
