<?php

namespace App\Http\Controllers;

use App\Models\Household;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\Request;

abstract class Controller
{
    use AuthorizesRequests;

    protected function household(Request $request): Household
    {
        return $request->user()->activeHousehold() ?? abort(409, 'Create or join a household first.');
    }
}
