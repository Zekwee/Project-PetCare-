<?php

namespace App\Http\Middleware;

use Closure;
use DateTimeZone;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SyncUserTimezone
{
    public function handle(Request $request, Closure $next): Response
    {
        $tz = $request->header('X-Timezone');
        $user = $request->user();

        if ($user && $tz && $user->timezone !== $tz && in_array($tz, DateTimeZone::listIdentifiers(), true)) {
            $user->forceFill(['timezone' => $tz])->save();
        }

        return $next($request);
    }
}
