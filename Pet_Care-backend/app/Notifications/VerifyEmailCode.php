<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class VerifyEmailCode extends Notification
{
    use Queueable;

    public function __construct(public readonly string $code) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your PetCare+ verification code')
            ->greeting(($notifiable->name ?? null) ? "Hi {$notifiable->name}!" : 'Hi!')
            ->line('Enter this code in the app to verify your email address:')
            ->line("**{$this->code}**")
            ->line('This code expires in '.config('petcare.email_verification.code_ttl_minutes').' minutes. If you did not create a PetCare+ account, you can ignore this email.');
    }
}
