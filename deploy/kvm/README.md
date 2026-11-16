# KVM 1 deployment

Prepared for Ubuntu, 1 vCPU / 4 GB RAM, a single queue worker, and external
Groq/OCR services. These templates have not been installed on a server.

1. Install Nginx, MySQL, Supervisor, Composer and PHP 8.3+ FPM/CLI with
   curl, mbstring, XML/DOM, MySQL PDO, GD, zip and OPcache. Set up a deployment
   user, SSH keys, firewall and a domain pointing to this server.
2. Follow the root README's installation steps. Configure production `.env`;
   do not copy development credentials blindly. Use MySQL, database cache/queue,
   local private/public storage, real SMTP and explicitly configured Groq model.
   Keep TRUSTED_PROXIES empty for direct Nginx access; configure actual proxy
   CIDRs if using a reverse proxy. Use daily log rotation (`LOG_STACK=daily`).
3. If migrating existing users, back up and import the database and BOTH public
   and private uploads; preserve APP_KEY. Never run fresh/wipe. Files stored in
   cloud buckets must be copied with their existing relative paths. Test a
   restoration before switching traffic.
4. Install nginx.conf after replacing the domain and PHP-FPM socket. Serve only
   the backend public directory. Run `nginx -t`, then enable HTTPS with Certbot
   and redirect HTTP to HTTPS before connecting the app.
5. Apply php.ini to FPM. Start with FPM `pm=ondemand`, `pm.max_children=4`,
   `pm.process_idle_timeout=10s`, `pm.max_requests=500`; tune from actual memory
   and latency measurements. Restart FPM after changing configuration.
6. Give www-data write access to storage and bootstrap/cache, and read access to
   application files. Install worker.conf under /etc/supervisor/conf.d/, then
   run `supervisorctl reread` and `supervisorctl update`.
7. Install this crontab for www-data:

```cron
* * * * * cd /var/www/petcare/Pet_Care-backend && /usr/bin/php artisan schedule:run >> /dev/null 2>&1
```

8. Back up MySQL plus uploads off-server daily, rotate logs, and monitor disk,
   RAM, CPU, queue failures and certificate renewal. Do not host Ollama here.
9. Verify /up and /api/health, registration/email OTP, Google login, pet and
   profile uploads, private record access, PDF export, Paw AI, OCR, and a real
   scheduled push notification on a physical device.
10. Replace every EXPO_PUBLIC_API_URL in petcare-mobile/eas.json with the final
    HTTPS domain plus /api, then rebuild the APK. Existing APKs keep their old
    endpoint. Do not switch off the old host until migration checks pass.

Local checks on 2026-11-16: backend 204 tests / 1,178 assertions, mobile 23
tests, ESLint, Composer validation/platform requirements and route registration
passed. Actual Linux/server configuration, capacity and provider credentials
still require verification on the target VPS.
