# Deploying Paconia on the Hostinger VPS

Paconia runs in Docker next to Kraftshed and the Triagon ERP. The installer finds the Caddy container that already
fronts the server, joins its network and adds a site block for the Paconia domain (on a plain server it uses
Nginx + certbot instead). Its database and uploads are separate from the other apps.

The live copy is on **srv2134797** (189.72.145.234) in `/opt/paconia`.

## Updates

```bash
cd /opt/paconia && ./deploy/deploy.sh
```

This pulls the latest code, backs up the database and uploads, rebuilds, upgrades the database and restarts. It stops
without changing anything if the backup fails.

**After the December 2026 update** (photo frames, one order flow) open the Desk and do these once:

1. **Settings → Business**: add the UPI ID, and the bank account if you want transfers. Website customers cannot pay
   until one of these, or Razorpay, is set.
2. **Stock → Count the shelf**: enter what you have, including the new frame materials (clear acrylic 2 mm, stands,
   hooks, fixing sets, frame mailers).
3. **Products → Rates and costs** and the three photo frames: check costs and prices against your own.
4. **Settings → Machines**: check the list against the machines you really have.

Old orders, quotes, customers and invoices are kept. Products you had already edited keep your edits.

## First installation

Point the domain first: two **A records**, `@` and `www`, both to the server's IP address. Then:

```bash
ssh root@<vps-ip>
git clone https://github.com/prathipanshanmugham/paconia.git /opt/paconia
cd /opt/paconia
bash deploy/bootstrap.sh paconia.com <your-email>
```

`www.paconia.com` redirects to `paconia.com`. It takes 5–8 minutes and ends by printing the **owner login**. Sign in at
`https://paconia.com/desk`, change the password and add staff in **Settings → Team**, then do the four steps above.

## Payments

Three ways, and any of them is enough:

- **UPI**: customers scan a code with the amount filled in and send the reference number. It appears on Today as
  "Check a payment"; once you confirm it, the order moves on.
- **Bank transfer**: works the same way.
- **Razorpay** (cards, UPI, net banking; confirms by itself). Add the live keys on the server:

```bash
cd /opt/paconia && nano .env
#   RAZORPAY_KEY_ID="rzp_live_..."
#   RAZORPAY_KEY_SECRET="..."
#   RAZORPAY_WEBHOOK_SECRET="..."      # any strong string; use the same one in the Razorpay dashboard
./deploy/deploy.sh
```

In the Razorpay dashboard add a webhook to `https://paconia.com/api/razorpay/webhook` with the events
`payment.captured` and `order.paid`. Razorpay asks for the policy pages: `/policies/terms`, `/policies/privacy`,
`/policies/refunds`, `/policies/shipping` (have your CA or lawyer read them once).

`PAYMENTS_DEMO="1"` shows a test payment button. Never leave it on for the live site.

## Backups

`deploy/backup.sh` saves the database and all uploaded files to `/opt/paconia/backups` (kept 14 days).
Schedule it nightly:

```bash
(crontab -l 2>/dev/null; echo "30 2 * * * /opt/paconia/deploy/backup.sh >> /var/log/paconia-backup.log 2>&1") | crontab -
```

Copy the `backups` folder off the server now and then (Google Drive, another machine).

To go back to the version before an update:

```bash
cd /opt/paconia
git log --oneline | head                                   # find the older version
git checkout <older-version> && docker compose build web tools
docker compose stop web
docker exec -i paconia-db pg_restore -U paconia -d paconia --clean --if-exists < backups/db-<date>.dump
docker compose up -d web
```

Run `git checkout main` before the next update.

## Useful commands

```bash
docker compose logs -f web                             # app logs
docker compose ps                                      # status
docker compose run --rm tools npx tsx prisma/seed.ts   # adds missing products and materials only
docker exec -it paconia-db psql -U paconia paconia     # database shell
```
