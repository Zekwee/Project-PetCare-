<?php

use App\Models\AppNotification;
use App\Models\AssistantConversation;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('petcare:send-reminders')->everyMinute()->withoutOverlapping();
Schedule::call(fn () => AssistantConversation::where('updated_at', '<', now()->subDays(30))->delete())->daily();
Schedule::call(fn () => AppNotification::where('created_at', '<', now()->subDays(30))->delete())->daily();
Schedule::command('petcare:send-reminders --weekly')->weeklyOn(0, '18:00')->withoutOverlapping();
