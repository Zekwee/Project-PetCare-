<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    /**
     * Index
     *
     * Active household owner only. Excludes authentication events. Household selection cannot be overridden by query parameters.
     *
     * @group Audit Logs
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function index(Request $request)
    {
        $data = $request->validate(['per_page' => ['sometimes', 'integer', 'between:1,100']]);
        $household = $request->user()->activeHousehold();
        abort_unless($household && $household->members()->whereKey($request->user()->id)
            ->wherePivot('role', 'owner')->exists(), 403);

        return AuditLog::where('household_id', $household->id)
            ->where('action', 'not like', 'auth.%')->latest('id')->paginate($data['per_page'] ?? 25);
    }

    /**
     * Authentication
     *
     * Only personal authentication/profile events. Cannot query another user. Anonymous failed logins are not exposed.
     *
     * @group Audit Logs
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function authentication(Request $request)
    {
        $data = $request->validate(['per_page' => ['sometimes', 'integer', 'between:1,100']]);

        return AuditLog::where('user_id', $request->user()->id)->where('action', 'like', 'auth.%')
            ->latest('id')->paginate($data['per_page'] ?? 25);
    }
}
