<?php

namespace App\Console\Commands;

use App\Services\ReminderService;
use Illuminate\Console\Command;

class SendReminders extends Command
{
    protected $signature = 'petcare:send-reminders {--weekly : Send the weekly summary instead}';

    protected $description = 'Queue push notifications for feedings, tasks and records that need attention';

    public function handle(ReminderService $reminders): int
    {
        $count = $this->option('weekly') ? $reminders->sendWeeklySummaries() : $reminders->sendDue();
        $this->info("Queued {$count} notification(s).");

        return self::SUCCESS;
    }
}
