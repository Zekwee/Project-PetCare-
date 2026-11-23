<?php

use Knuckles\Scribe\Extracting\Strategies\Responses\ResponseCalls;

// Scribe is a dev dependency. Production can serve the prebuilt static docs
// without loading its configuration or installing development packages.
if (! class_exists(\Knuckles\Scribe\Config\Defaults::class)) {
    return [];
}

$config = require base_path('vendor/knuckleswtf/scribe/config/scribe.php');
$config['title'] = 'PetCare+ API';
$config['description'] = 'Laravel 13 and Sanctum API. Permissions are enforced by household membership, owner checks and model Policies. Tokens currently use default Sanctum abilities; granular token scopes are not enforced.';
$config['type'] = 'static';
$config['static']['output_path'] = 'public/docs';
$config['base_url'] = 'https://petcareplus.tech';
$config['auth'] = array_replace($config['auth'], [
    'enabled' => true,
    'default' => true,
    'in' => 'bearer',
    'name' => 'Authorization',
    'use_value' => null,
    'placeholder' => '{{auth_token}}',
    'extra_info' => 'Login or register to obtain a token. Google-only accounts use /auth/google with a valid Google ID token. A bearer token authenticates a user but does not bypass Policies. Owner/caregiver/helper permissions are household-scoped. No granular tokenCan or abilities middleware is currently enforced. Authentication failures return 401; forbidden resource or role access returns 403. Verified-email gates are documented per endpoint. Signed downloads require the complete unmodified expiring URL.',
]);
$config['intro_text'] = 'The /api and /api/v1 prefixes expose the same functions. Lists generally use the active household; model-bound operations check membership of the resource household. Authentication logs are personal, while household audit logs are owner-only. Response examples are illustrative and do not prove a live request passed. Never publish real tokens or passwords. Use the maintained Postman demo collection for automatic token capture.';
// Generate examples from annotations only; never execute API requests to collect responses.
$config['strategies']['responses'] = array_values(array_filter(
    $config['strategies']['responses'],
    fn ($strategy) => (is_array($strategy) ? $strategy[0] : $strategy) !== ResponseCalls::class,
));

return $config;
