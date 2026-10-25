<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PasswordResetCode extends Notification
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
            ->subject('Your PetCare+ password reset code')
            ->greeting("Hi {$notifiable->name}!")
            ->line('Enter this code in the app to reset your password:')
            ->line("**{$this->code}**")
            ->line('This code expires in '.config('petcare.email_verification.code_ttl_minutes').' minutes. If you did not request a password reset, you can ignore this email — your password will not change.');
    }
}
