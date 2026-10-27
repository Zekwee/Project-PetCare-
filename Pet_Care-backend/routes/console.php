<?php

use App\Models\AppNotification;
use App\Models\AssistantConversation;
use Illuminate\Support\Facades\Schedule;


Schedule::command('petcare:send-reminders')->everyMinute()->withoutOverlapping();
Schedule::call(fn () => AssistantConversation::where('updated_at', '<', now()->subDays(30))->delete())->daily();
Schedule::call(fn () => AppNotification::where('created_at', '<', now()->subDays(30))->delete())->daily();
Schedule::command('petcare:send-reminders --weekly')->weeklyOn(0, '18:00')->withoutOverlapping();
