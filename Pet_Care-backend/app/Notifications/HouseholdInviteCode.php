<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class HouseholdInviteCode extends Notification
{
    use Queueable;

    public function __construct(
        public readonly string $code,
        public readonly string $householdName,
        public readonly string $inviterName,
        public readonly bool $registered,
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->subject("{$this->inviterName} invited you to {$this->householdName} on PetCare+")
            ->greeting('You have been invited!')
            ->line("{$this->inviterName} wants you to join **{$this->householdName}** on PetCare+ to help care for their pets.");

        if (! $this->registered) {
            $mail->line('Create a free PetCare+ account with this email address first, then:');
        }

        return $mail
            ->line('Open the app → Profile → Household → enter this invite code:')
            ->line("**{$this->code}**")
            ->line('This invite expires in 24 hours. If you were not expecting this, you can ignore this email.');
    }
}
