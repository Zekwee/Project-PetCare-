<?php

namespace App\Services;

use Firebase\JWT\JWK;
use Firebase\JWT\JWT;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Throwable;

class GoogleTokenVerifier
{
    private const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

    private const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

    /** @return array<string, mixed>|null token payload, or null if invalid */
    public function verify(string $idToken): ?array
    {
        $keys = $this->keys();
        if (empty($keys['keys'])) {
            return null;
        }

        try {
            $payload = (array) JWT::decode($idToken, JWK::parseKeySet($keys));
        } catch (Throwable) {
            return null;
        }

        if (! in_array($payload['iss'] ?? null, self::ISSUERS, true)) {
            return null;
        }
        if (! in_array($payload['aud'] ?? null, config('petcare.google.client_ids'), true)) {
            return null;
        }

        return $payload;
    }

    private function keys(): array
    {
        $cached = Cache::get('google_jwks');
        if (is_array($cached) && ! empty($cached['keys'])) {
            return $cached;
        }

        try {
            $response = Http::connectTimeout(3)->timeout(10)->get(self::CERTS_URL);
        } catch (Throwable) {
            return [];
        }

        $keys = $response->json();
        if ($response->successful() && ! empty($keys['keys'])) {
            Cache::put('google_jwks', $keys, now()->addHour());

            return $keys;
        }

        return [];
    }
}
