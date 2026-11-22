# Audit logging

Deploy the new source before running `php artisan migrate --force` on the production backend. Back up the production database first. Restart queue workers and reload PHP-FPM using the existing deployment process. This change has not been deployed by the local implementation task. No APK rebuild is needed for recording or the Postman endpoints.

## Captured actions

- REST: registration, password/Google login, logout, profile update; pet/task/medical record create/update/delete; task completion; household creation, invite creation/acceptance, email invitation and member removal.
- Confirmed Paw AI writes: task creation/completion, feeding and medical note creation. Read-only tools and duplicate/no-op assistant results do not generate success entries.
- Failed password/Google login requests that reach validation/controller processing are anonymous. Requests rejected upstream by authentication/rate-limit middleware may not reach this logger. Malformed requests, failed operations other than login, CLI/admin database writes and historical actions are not reconstructed.

Each entry stores actor/household IDs, action, subject type/ID, result, HTTP status and UTC timestamp. `fields` lists allowlisted submitted field names; it is not a before/after value diff. No request/response snapshots, credentials, tokens, OTPs, emails, AI chat text, medical contents, filenames or IP addresses are stored in the new audit table. Existing logs written before deployment are unaffected. Assistant diagnostic logs now omit tool arguments.

The request middleware wraps selected database operations and the audit insert in one transaction. Assistant tool writes use the same approach. An audit insert failure rolls back database mutations; existing filesystem, cache and external email/push effects are not transactional. REST task-completion entries record successful requests and can include an already-completed task; do not interpret the count as newly completed tasks.

## Read access

- `GET /api/audit-logs?per_page=25`: current household owner only; returns that household's non-authentication events.
- `GET /api/auth/activity?per_page=25`: only the signed-in user's authentication/profile events.
- Both support `page` pagination and `per_page` from 1 to 100; `/api/v1` aliases are available.
- Anonymous failed-login events are only available through restricted server/database access. They cannot safely be attributed to an account merely from a submitted email.
- There are no API create/update/delete operations on audit entries. Database administrators still have database access; this is not a tamper-proof external ledger.

Deleting users/households sets their references to null and retains the audit entries. Set and document a suitable retention period before broader rollout; this migration does not add an automatic purge policy.

## Postman demonstration

Re-import the refreshed collection. Login, create/update a disposable pet, then open Audit Logs > Household Activity. Open My Authentication Activity to inspect your login. A caregiver/helper should receive 403 on household history. Confirm that secrets and medical text never appear in `fields`.

Use the existing backend test environment (SQLite in-memory): `php vendor/pestphp/pest/bin/pest --compact tests/Feature/AuditLogTest.php`.
