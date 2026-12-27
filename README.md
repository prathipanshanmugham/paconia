# Paconia

Website and in-house system for **Paconia** (Triagon Ventures, Perundurai, Erode): photo frames, labels, stickers,
boxes, pouches, cards and engraved gifts, made in Paconia's own unit.

One app, two sides:

| Area | Who | What it does |
|---|---|---|
| **Website** (`/`) | Customers | 17 products with live price and 3D preview, photo frames made from the customer's own photos, cart, checkout with or without an account, and one private page per order to check the proof, pay, send files and download bills |
| **Desk** (`/desk`) | Staff | Today (a to-do list), orders, quotes, production board, customers, stock and purchases, money and GST, products and prices, settings |

## How an order moves

One set of rules (`src/lib/flow.ts`) decides what an order is waiting for. The website, the Desk and the AI tools all
read it, so they never disagree.

1. **Ordered** on the website, at the counter, from an accepted quote or by an AI agent.
2. **Artwork**: staff send a proof; the customer approves it or asks for changes on their private page. Photo frames
   skip this step because the customer places the photos and words themselves and confirms them before ordering.
3. **Payment rule**, set per order: full payment first, half now, pay at pickup, or on account (credit).
   *Nothing is printed until the artwork is approved and the rule is met.* Production then starts by itself and the
   ready date is worked out in working days.
4. **Making**: the board shows only the stages each job needs. Finishing the first stage takes the material out of stock.
5. **Hand-over**: the balance has to be in before goods leave (the owner or manager can let an order go and collect
   later). The GST invoice is made at hand-over.
6. **After**: money still owed, refunds and credit notes stay on Today until they are settled.

Website orders nobody pays for close after 7 days. Quotes expire at the end of their last day and are renewed at
today's rates; special rates are kept.

## Prices and margins

Every price comes from one engine (`src/lib/pricing.ts`): sheet layout for print work, label plus blank for pouches,
machine time for laser work, and photo, board, cover and assembly for frames. It returns the selling price and the
studio's cost, so every quote line and order shows its margin to the roles that may see costs. Rate × quantity always
equals the line total, and bills round to the whole rupee. Rates are in **Desk → Products → Rates and costs**, material costs in
**Desk → Stock**.

GST (check with your CA): boxes 4819 5%; labels and tags 4821, cards 4909, printed matter 4911, pouches 3923 and
acrylic 3926 18%; wood 4421, wooden frames 4414 and leather 4205 5%. CGST + SGST inside Tamil Nadu, IGST elsewhere.

## Photo frames

Wooden, acrylic and collage (4, 6 or 9 photos). The customer uploads photos, moves and zooms each one, picks a border,
pattern, photo shape, table or wall fixing and lettering, and types names in English or Tamil. Small photos are flagged
before ordering. Each order gives the studio three ready files: the photo print sheet, the laser cutting file and the
engraving file (`src/lib/frameArt.ts`), sized for one 600 × 400 mm sheet on the laser.

## AI agents (MCP) and API

The owner creates connections in **Desk → Settings → AI access**. Each one works as one team member (their role
applies), can only look or can also change things, and every change is logged with its name.

- Claude custom connector: `https://paconia.com/mcp/<key>`
- MCP clients that send headers: `POST https://paconia.com/mcp` with `Authorization: Bearer <key>`
- Scripts: `GET /api/v1/tools` lists the tools; `POST /api/v1/tools/<name>` with a JSON body runs one

30 tools: 13 that look things up (today, products, exact prices with margin, orders, quotes, customers, stock,
production, enquiries, reports) and 17 that change things (customers, quotes, orders, payments, refunds, invoices,
credit notes, artwork approval, jobs, hand-over, stock, expenses, enquiries). They follow the same order rules as the Desk.

## Product pictures

- **3D previews** (three.js, browser only) change with size, material, finish, words and photos. Without WebGL the page
  shows the still picture.
- **Stills** for cards and the home page are made from the same models. After adding a product, run the app and
  `python3 scripts/render_mockups.py http://localhost:3000 <slug>` (add `shelf` for the five frames on the home page).
- **Real photos**: Desk → Products → a product → Photos (up to 8). The first one becomes the card picture.
- Page motion (folding box, order steps, product strip, reveals) switches off for visitors who ask for reduced motion.

## Roles

| Role | Can use |
|---|---|
| Owner | Everything |
| Manager | Everything except team logins and AI access |
| Designer | Orders, proofs, quotes, customers, production, calculators |
| Operator | Orders, production, stock, calculators; does not see costs |
| Accounts | Orders, quotes, customers, money, stock, calculators |

## Stack

Next.js 14 (App Router, server actions), PostgreSQL 16, Prisma 7, Tailwind, three.js, Razorpay, Docker. Type: Figtree,
with Lora, Great Vibes and Noto Serif Tamil for engraving. Uploaded files live in a Docker volume and are served
through `/api/files/<id>` with access checks: product photos are public, artwork and customers' photos are not.

## Run locally

```bash
cp .env.example .env            # set DATABASE_URL, AUTH_SECRET; PAYMENTS_DEMO="1" to test without real payments
npm install
npx prisma migrate deploy
SEED_DEMO=1 npx tsx prisma/seed.ts   # owner login from OWNER_EMAIL/OWNER_PASSWORD + optional demo data
npm run dev
npm test                             # needs the database; checks prices, GST and the order rules
```

Demo staff (only with `SEED_DEMO=1`): manager@, designer@, operator@, accounts@paconia.in, password `Demo@12345`.

## Deploy

See [DEPLOY.md](DEPLOY.md). First time: `bash deploy/bootstrap.sh <domain> <email>`. Updates: `./deploy/deploy.sh`.
