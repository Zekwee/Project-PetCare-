# API authentication and permissions

Scribe documents existing authorization; it does not implement permission checks. The API authenticates with Laravel Sanctum. Current tokens have default abilities and the application does not enforce granular `tokenCan`, `ability` or `abilities` scopes.

| Operation | Enforced access |
|---|---|
| Password registration/login and recovery | Public; validation and rate limits apply. Google-only accounts cannot use password login until a password is legitimately established. |
| Profile, account controls and notification preferences | Signed-in user's own account only. Password/email changes require current password. |
| Household lists and switching | Membership of the selected household; switching uses HouseholdPolicy. |
| Invite creation, email invitation, member removal | Owner of active household. Verified email required for create/email invite. Owners cannot remove themselves or other owners. |
| Invite preview/acceptance | Preview requires verified email. Acceptance requires a valid unexpired single-use invite and explicit user action; it does not independently require verified email in the route. |
| Pet/task lists and creation | Active household members, including helpers. |
| Pet/task/medical record viewing and updates | Membership of the resource household, checked through the relevant Policy. This can differ from the currently selected household. |
| Pet/task/medical record deletion | Owner or caregiver of the resource household. Helpers are denied. |
| Pet gallery upload/delete and feeding | PetPolicy update, available to resource household members, including helpers. Photo deletion is not governed by PetPolicy delete. |
| OCR | PetPolicy update plus verified email. |
| Paw AI | Conversations belong to their user; send/confirm requires verified email. Write tools revalidate resource membership/Policies after confirmation. |
| Household audit history | Active household owner only; excludes authentication events. |
| Authentication history | Personal events only. Anonymous failed logins remain restricted to server/database access. |
| Notifications | Signed-in user's own notifications only. |
| Medical file and PDF downloads | Complete expiring signed URL; these are bearer-link capabilities and must not be shared publicly. A Sanctum token alone is insufficient. |
| Public photo endpoint | Public; private records are blocked. |

Authenticated routes return 401 without a valid token; resource/role denials return 403. Validation/business rules can return 422 or another documented status. Responses in Scribe are illustrative, not live execution evidence.

## Rebuild documentation safely

From the backend: `php artisan scribe:generate --scribe-dir=.scribe-access --no-upgrade-check --no-interaction`.

The project config removes the ResponseCalls strategy. Generation therefore does not execute API requests to collect sample responses. Rules and model metadata can still be inspected during extraction. Existing `.scribe` customizations remain intact; the access-documentation intermediates use `.scribe-access` instead.

Output: `public/docs/index.html`, `public/docs/collection.json`, `public/docs/openapi.yaml`. Serve through the local Laravel server and open `/docs/index.html` or open the generated HTML locally. Static docs must be separately deployed before claiming they are available on the production host. Generated Postman has both `/api` and `/api/v1` paths; the maintained demo collection remains useful for token-saving scripts.

The prebuilt `public/docs` files are tracked for deployment through Git. Production does not need Scribe or other development dependencies to serve them. The Scribe config safely returns an empty array when the development package is absent, so production `config:cache` remains usable. Rebuild documentation on the development machine after changing routes or annotations, then commit the generated files together with source changes. No database migration or APK rebuild is required for this documentation update.

Use a private/local value for `auth_token` after importing Scribe's collection. Examples contain placeholders only. Do not export real credentials or tokens.
