-- CreateEnum
CREATE TYPE "MachineRole" AS ENUM ('PRINTER', 'LAMINATOR', 'CUTTER', 'GUILLOTINE', 'LASER', 'BENCH', 'OTHER');

-- AlterTable
ALTER TABLE "Material" ALTER COLUMN "onHand" SET DATA TYPE DECIMAL(14,4);

-- AlterTable
ALTER TABLE "StockMove" ALTER COLUMN "qty" SET DATA TYPE DECIMAL(14,4);

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "billNo" TEXT,
ADD COLUMN     "closeNote" TEXT,
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paidBy" "PayMethod",
ADD COLUMN     "paidRef" TEXT;

-- AlterTable
ALTER TABLE "Machine" ADD COLUMN     "role" "MachineRole" NOT NULL DEFAULT 'OTHER';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "advanceDue" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "artworkOkAt" TIMESTAMP(3),
ADD COLUMN     "billAddress" TEXT,
ADD COLUMN     "billGstin" TEXT,
ADD COLUMN     "billName" TEXT,
ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "claim" JSONB,
ADD COLUMN     "credited" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "dueFixed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "handedAt" TIMESTAMP(3),
ADD COLUMN     "roundOff" DECIMAL(6,2) NOT NULL DEFAULT 0,
ADD COLUMN     "token" TEXT;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "note" TEXT,
ADD COLUMN     "sort" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "reprintQty" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reprints" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "acceptedBy" TEXT,
ADD COLUMN     "fulfilment" "Fulfilment" NOT NULL DEFAULT 'PICKUP',
ADD COLUMN     "roundOff" DECIMAL(6,2) NOT NULL DEFAULT 0,
ADD COLUMN     "sentAt" TIMESTAMP(3),
ADD COLUMN     "shipping" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "terms" "PaymentTerms" NOT NULL DEFAULT 'PREPAID',
ADD COLUMN     "token" TEXT;

-- AlterTable
ALTER TABLE "QuoteLine" ADD COLUMN     "note" TEXT,
ADD COLUMN     "special" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "roundOff" DECIMAL(6,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "refund" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "CreditNote" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "taxable" DECIMAL(12,2) NOT NULL,
    "cgst" DECIMAL(12,2) NOT NULL,
    "sgst" DECIMAL(12,2) NOT NULL,
    "igst" DECIMAL(12,2) NOT NULL,
    "roundOff" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "CreditNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CreditNote_number_key" ON "CreditNote"("number");

-- CreateIndex
CREATE INDEX "CreditNote_orderId_idx" ON "CreditNote"("orderId");

-- Existing orders and quotes get their own secret links
UPDATE "Order" SET "token" = replace(gen_random_uuid()::text, '-', '') WHERE "token" IS NULL;
UPDATE "Quote" SET "token" = replace(gen_random_uuid()::text, '-', '') WHERE "token" IS NULL;
ALTER TABLE "Order" ALTER COLUMN "token" SET NOT NULL;
ALTER TABLE "Quote" ALTER COLUMN "token" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Order_token_key" ON "Order"("token");

-- CreateIndex
CREATE UNIQUE INDEX "Quote_token_key" ON "Quote"("token");

-- AddForeignKey
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------------------------
-- Bring existing records in line with the new rules
-- ---------------------------------------------------------------------------------------------------------------

-- Artwork already approved, and goods already handed over
UPDATE "Order" SET "artworkOkAt" = COALESCE((SELECT max(p."respondedAt") FROM "Proof" p WHERE p."orderId" = "Order"."id" AND p."status" = 'APPROVED'), "placedAt") WHERE "status" IN ('APPROVED', 'IN_PRODUCTION', 'READY', 'DISPATCHED', 'COMPLETED');
UPDATE "Order" SET "handedAt" = COALESCE((SELECT min(i."issuedAt") FROM "Invoice" i WHERE i."orderId" = "Order"."id"), "updatedAt") WHERE "status" IN ('DISPATCHED', 'COMPLETED');
-- The ready date is now set when printing starts, so orders still waiting for the customer stop looking late
UPDATE "Order" SET "dueDate" = NULL WHERE "status" IN ('PLACED', 'PROOF_SENT', 'CHANGES_REQUESTED');
UPDATE "Job" SET "dueDate" = NULL WHERE "stage" = 'PREPRESS';

-- Item order, and customer notes moved out of the invoice text
UPDATE "OrderItem" t SET "sort" = r.n FROM (SELECT "id", row_number() OVER (PARTITION BY "orderId" ORDER BY "id") - 1 AS n FROM "OrderItem") r WHERE r."id" = t."id";
UPDATE "OrderItem" SET "note" = split_part("summary", ' · Note: ', 2), "summary" = split_part("summary", ' · Note: ', 1) WHERE position(' · Note: ' in "summary") > 0;
UPDATE "QuoteLine" SET "special" = true, "summary" = replace("summary", ' · special rate', '') WHERE position(' · special rate' in "summary") > 0;
UPDATE "OrderItem" SET "summary" = replace("summary", ' · special rate', '') WHERE position(' · special rate' in "summary") > 0;
UPDATE "OrderItem" SET "summary" = replace("summary", ' · ', ', ') WHERE position(' · ' in "summary") > 0;
UPDATE "QuoteLine" SET "summary" = replace("summary", ' · ', ', ') WHERE position(' · ' in "summary") > 0;
UPDATE "Quote" SET "sentAt" = "updatedAt" WHERE "status" = 'SENT';
-- Quotes stay valid to the end of their last day, India time
UPDATE "Quote" SET "validUntil" = date_trunc('day', "validUntil" + interval '330 minutes') + interval '1 day' - interval '1 second' - interval '330 minutes' WHERE "status" IN ('DRAFT', 'SENT');

-- New stock items (added only if missing)
INSERT INTO "Material" ("id","code","name","category","uom","sheetW","sheetH","colour","needsWhite","cost","price","onHand","reorderLevel","reorderQty") VALUES (replace(gen_random_uuid()::text, '-', ''), 'ACR-2-CLR', 'Clear acrylic 2 mm (frame cover)', 'LASER', 'sheet', 600, 400, '#E6F3F7', false, 220, 330, 0, 4, 12) ON CONFLICT ("code") DO NOTHING;
INSERT INTO "Material" ("id","code","name","category","uom","sheetW","sheetH","colour","needsWhite","cost","price","onHand","reorderLevel","reorderQty") VALUES (replace(gen_random_uuid()::text, '-', ''), 'CORK-SHT', 'Cork sheet 2 mm, self-adhesive', 'LASER', 'sheet', 600, 400, '#B98A58', false, 95, 150, 0, 3, 10) ON CONFLICT ("code") DO NOTHING;
INSERT INTO "Material" ("id","code","name","category","uom","sheetW","sheetH","colour","needsWhite","cost","price","onHand","reorderLevel","reorderQty") VALUES (replace(gen_random_uuid()::text, '-', ''), 'FRM-STAND', 'Photo frame table stand', 'CONSUMABLE', 'pcs', NULL, NULL, NULL, false, 9, 16, 0, 20, 100) ON CONFLICT ("code") DO NOTHING;
INSERT INTO "Material" ("id","code","name","category","uom","sheetW","sheetH","colour","needsWhite","cost","price","onHand","reorderLevel","reorderQty") VALUES (replace(gen_random_uuid()::text, '-', ''), 'FRM-HOOK', 'Photo frame wall hook with screw', 'CONSUMABLE', 'pcs', NULL, NULL, NULL, false, 4, 8, 0, 20, 100) ON CONFLICT ("code") DO NOTHING;
INSERT INTO "Material" ("id","code","name","category","uom","sheetW","sheetH","colour","needsWhite","cost","price","onHand","reorderLevel","reorderQty") VALUES (replace(gen_random_uuid()::text, '-', ''), 'FRM-FIX', 'Frame screws and mounting tape set', 'CONSUMABLE', 'set', NULL, NULL, NULL, false, 4, 8, 0, 30, 100) ON CONFLICT ("code") DO NOTHING;
INSERT INTO "Material" ("id","code","name","category","uom","sheetW","sheetH","colour","needsWhite","cost","price","onHand","reorderLevel","reorderQty") VALUES (replace(gen_random_uuid()::text, '-', ''), 'MAILER-F', 'Frame mailer with corner guards', 'PACKING', 'pcs', NULL, NULL, NULL, false, 20, 30, 0, 20, 100) ON CONFLICT ("code") DO NOTHING;

-- Existing stock items whose names changed (only if nobody renamed them)
UPDATE "Material" SET "name" = 'Brown veg-tan leather 1.8 mm' WHERE "code" = 'LTH-BRN' AND "name" = 'Brown leather 1.8 mm';
UPDATE "Material" SET "name" = 'Black veg-tan leather 1.8 mm' WHERE "code" = 'LTH-BLK' AND "name" = 'Black leather 1.8 mm';
UPDATE "Material" SET "code" = 'BLADE-UC', "name" = 'Cutter blade (UC400)' WHERE "code" = 'BLADE-TC' AND "name" = 'Toyocut cutting blade' AND NOT EXISTS (SELECT 1 FROM "Material" WHERE "code" = 'BLADE-UC');

-- Products: update the ones that still have the original text or options
UPDATE "Product" SET "description" = 'Individual stickers cut right around your design. Waterproof white PP, clear or holographic, with a protective lamination.', "updatedAt" = now() WHERE "slug" = 'die-cut-stickers' AND "description" = 'Individual stickers through-cut around your design on the Toyocut. Waterproof white PP, clear or holographic, with a protective lamination.';
UPDATE "Product" SET "name" = 'Labelled stand-up pouches', "updatedAt" = now() WHERE "slug" = 'printed-pouches' AND "name" = 'Printed stand-up pouches';
UPDATE "Product" SET "tagline" = 'Zip-lock pouches with your label already on, from 50 pieces', "updatedAt" = now() WHERE "slug" = 'printed-pouches' AND "tagline" = 'Zip-lock pouches printed in full colour, from 50 pieces';
UPDATE "Product" SET "description" = 'Food-safe zip-lock stand-up pouches in white or brown kraft. We print your full-colour label on waterproof stock, laminate it and apply it by hand, so the pouches arrive ready to fill.', "updatedAt" = now() WHERE "slug" = 'printed-pouches' AND "description" = 'Toner-printable zip-lock stand-up pouches printed directly on the OKI. White ink under the colour on brown kraft. Food-safe inner layer.';
UPDATE "Product" SET "config" = '{"sizes":[{"label":"100 g pouch, 130 × 200 mm","w":130,"h":200,"code":"100","lw":90,"lh":110},{"label":"250 g pouch, 160 × 240 mm","w":160,"h":240,"code":"250","lw":110,"lh":130},{"label":"500 g pouch, 200 × 300 mm","w":200,"h":300,"code":"500","lw":140,"lh":160}],"custom":null,"materials":["PCH-WK","PCH-KR"],"finishes":["matte","gloss"],"sides":true,"labelStock":"PP-WHT","cut":"kiss","form":"flat","bleed":1,"gap":3,"qtyTiers":[50,100,250,500,1000],"minQty":50}'::jsonb, "updatedAt" = now() WHERE "slug" = 'printed-pouches' AND "config" = '{"sizes":[{"label":"100 g · 130 × 200 mm","w":130,"h":200,"code":"100"},{"label":"250 g · 160 × 240 mm","w":160,"h":240,"code":"250"},{"label":"500 g · 200 × 300 mm","w":200,"h":300,"code":"500"}],"custom":null,"materials":["PCH-WK","PCH-KR"],"finishes":["none"],"cut":"none","form":"flat","bleed":0,"gap":0,"qtyTiers":[50,100,250,500,1000],"minQty":50}'::jsonb;
UPDATE "Product" SET "config" = jsonb_set("config", '{finishes}', '["matte","gloss"]'::jsonb) WHERE "slug" = 'printed-pouches' AND "config"->'finishes' = '["none"]'::jsonb;
UPDATE "Product" SET "config" = '{"sizes":[{"label":"Standard 89 × 51","w":89,"h":51},{"label":"European 85 × 55","w":85,"h":55},{"label":"Square 64 × 64","w":64,"h":64}],"custom":null,"materials":["CRD-350","TEX-300","KRF-CRD","BLK-CRD"],"finishes":["matte","soft","gloss","none"],"sides":true,"cut":"guillotine","form":"flat","bleed":2,"gap":0,"qtyTiers":[100,200,500,1000,2000],"minQty":100,"extras":[{"code":"corners","label":"Rounded corners","price":0.4,"per":"piece","cost":0.12}]}'::jsonb, "updatedAt" = now() WHERE "slug" = 'business-cards' AND "config" = '{"sizes":[{"label":"Standard 89 × 51","w":89,"h":51},{"label":"European 85 × 55","w":85,"h":55},{"label":"Square 64 × 64","w":64,"h":64}],"custom":null,"materials":["CRD-350","TEX-300","KRF-CRD","BLK-CRD"],"finishes":["matte","soft","gloss","none"],"sides":true,"cut":"guillotine","form":"flat","bleed":2,"gap":0,"qtyTiers":[100,200,500,1000,2000],"minQty":100,"extras":[{"code":"corners","label":"Rounded corners","price":0.4,"per":"piece"}]}'::jsonb;
UPDATE "Product" SET "config" = '{"sizes":[{"label":"5 × 7 in (127 × 178)","w":127,"h":178},{"label":"A5 (148 × 210)","w":148,"h":210},{"label":"Square 6 in (152 × 152)","w":152,"h":152}],"custom":null,"materials":["TEX-300","MET-300","BLK-CRD","KRF-CRD"],"finishes":["none","matte","soft"],"sides":true,"cut":"guillotine","form":"flat","bleed":2,"gap":0,"qtyTiers":[25,50,100,200,500],"minQty":25,"extras":[{"code":"envelope","label":"Envelope","price":8,"per":"piece","material":"ENV-57"},{"code":"lace","label":"Laser-cut lace border","price":18,"per":"piece","cost":1.5,"minutes":0.8}]}'::jsonb, "updatedAt" = now() WHERE "slug" = 'invitations' AND "config" = '{"sizes":[{"label":"5 × 7 in (127 × 178)","w":127,"h":178},{"label":"A5 (148 × 210)","w":148,"h":210},{"label":"Square 6 in (152 × 152)","w":152,"h":152}],"custom":null,"materials":["TEX-300","MET-300","BLK-CRD","KRF-CRD"],"finishes":["none","matte","soft"],"sides":true,"cut":"guillotine","form":"flat","bleed":2,"gap":0,"qtyTiers":[25,50,100,200,500],"minQty":25,"extras":[{"code":"envelope","label":"Envelope","price":8,"per":"piece","material":"ENV-57"},{"code":"lace","label":"Laser-cut lace border","price":18,"per":"piece"}]}'::jsonb;
UPDATE "Product" SET "description" = 'Laser-cut 3 mm acrylic with your name and logo engraved to a frosted finish. Add wall standoffs or a desk stand. Engraving is one tone; it is not colour printed.', "updatedAt" = now() WHERE "slug" = 'acrylic-signs' AND "description" = 'Laser-cut 3 mm acrylic with your text and logo engraved. Add wall standoffs or a desk stand.';
UPDATE "Product" SET "config" = '{"sizes":[{"label":"Desk name plate 200 × 60","w":200,"h":60},{"label":"Sign 300 × 200","w":300,"h":200},{"label":"Sign 450 × 300","w":450,"h":300}],"custom":{"minW":50,"maxW":580,"minH":30,"maxH":380},"materials":["ACR-3-BLK","ACR-3-CLR","ACR-3-WHT","ACR-3-GLD"],"finishes":["engrave","cut"],"text":true,"font":"classic","cut":"laser","form":"flat","bleed":0,"gap":2,"qtyTiers":[1,2,5,10,25],"minQty":1,"extras":[{"code":"standoff","label":"Wall standoffs (set of 4)","price":120,"per":"piece","material":"STANDOFF"},{"code":"stand","label":"Desk stand","price":60,"per":"piece","cost":24,"minutes":0.6}]}'::jsonb, "updatedAt" = now() WHERE "slug" = 'acrylic-signs' AND "config" = '{"sizes":[{"label":"Desk name plate 200 × 60","w":200,"h":60},{"label":"Sign 300 × 200","w":300,"h":200},{"label":"Sign 450 × 300","w":450,"h":300}],"custom":{"minW":50,"maxW":580,"minH":30,"maxH":380},"materials":["ACR-3-CLR","ACR-3-BLK","ACR-3-WHT","ACR-3-GLD"],"finishes":["engrave","cut"],"cut":"laser","form":"flat","bleed":0,"gap":2,"qtyTiers":[1,2,5,10,25],"minQty":1,"extras":[{"code":"standoff","label":"Wall standoffs (set of 4)","price":120,"per":"piece","material":"STANDOFF"},{"code":"stand","label":"Desk stand","price":60,"per":"piece"}]}'::jsonb;
UPDATE "Product" SET "config" = "config" || '{"text":true,"font":"classic"}'::jsonb WHERE "slug" = 'acrylic-signs' AND NOT ("config" ? 'text');
UPDATE "Product" SET "config" = '{"sizes":[{"label":"Small 120 × 80","w":120,"h":80},{"label":"Medium 150 × 100","w":150,"h":100},{"label":"Large 200 × 120","w":200,"h":120}],"custom":null,"materials":["ACR-3-GLD","ACR-3-SLV","ACR-3-BLK","ACR-3-WHT"],"finishes":["cut"],"text":true,"font":"script","cut":"laser","form":"flat","bleed":0,"gap":2,"qtyTiers":[1,2,5,10,25],"minQty":1}'::jsonb, "updatedAt" = now() WHERE "slug" = 'cake-toppers' AND "config" = '{"sizes":[{"label":"Small 120 × 80","w":120,"h":80},{"label":"Medium 150 × 100","w":150,"h":100},{"label":"Large 200 × 120","w":200,"h":120}],"custom":null,"materials":["ACR-3-GLD","ACR-3-SLV","ACR-3-BLK","ACR-3-WHT"],"finishes":["cut"],"cut":"laser","form":"flat","bleed":0,"gap":2,"qtyTiers":[1,2,5,10,25],"minQty":1}'::jsonb;
UPDATE "Product" SET "config" = "config" || '{"text":true,"font":"script"}'::jsonb WHERE "slug" = 'cake-toppers' AND NOT ("config" ? 'text');
UPDATE "Product" SET "description" = 'Cut and engraved on vegetable-tanned leather. Add a split keyring or a brass rivet. Popular for corporate gifts and product branding.', "updatedAt" = now() WHERE "slug" = 'leather-tags' AND "description" = 'Cut and engraved on genuine leather. Add a split keyring or a brass rivet. Popular for corporate gifts and product branding.';
UPDATE "Product" SET "config" = '{"sizes":[{"label":"Keychain 70 × 35","w":70,"h":35},{"label":"Label 50 × 30","w":50,"h":30},{"label":"Patch 60 × 60","w":60,"h":60}],"custom":{"minW":25,"maxW":150,"minH":20,"maxH":150},"materials":["LTH-VEG","LTH-BRN","LTH-BLK"],"finishes":["engrave"],"text":true,"font":"classic","cut":"laser","form":"flat","bleed":0,"gap":2,"qtyTiers":[10,25,50,100,250],"minQty":10,"extras":[{"code":"keyring","label":"Split keyring","price":8,"per":"piece","material":"KEYRING"},{"code":"rivet","label":"Brass rivet","price":3,"per":"piece","material":"RIVET"}]}'::jsonb, "updatedAt" = now() WHERE "slug" = 'leather-tags' AND "config" = '{"sizes":[{"label":"Keychain 70 × 35","w":70,"h":35},{"label":"Label 50 × 30","w":50,"h":30},{"label":"Patch 60 × 60","w":60,"h":60}],"custom":{"minW":25,"maxW":150,"minH":20,"maxH":150},"materials":["LTH-VEG","LTH-BRN","LTH-BLK"],"finishes":["engrave"],"cut":"laser","form":"flat","bleed":0,"gap":2,"qtyTiers":[10,25,50,100,250],"minQty":10,"extras":[{"code":"keyring","label":"Split keyring","price":8,"per":"piece","material":"KEYRING"},{"code":"rivet","label":"Brass rivet","price":3,"per":"piece","material":"RIVET"}]}'::jsonb;
UPDATE "Product" SET "config" = "config" || '{"text":true,"font":"classic"}'::jsonb WHERE "slug" = 'leather-tags' AND NOT ("config" ? 'text');
UPDATE "Product" SET "config" = '{"sizes":[{"label":"Round 90 mm","w":90,"h":90,"round":true},{"label":"Square 95 mm","w":95,"h":95},{"label":"Hexagon 100 mm","w":100,"h":87,"hex":true}],"custom":{"minW":30,"maxW":380,"minH":30,"maxH":380},"materials":["MDF-3","PLY-3"],"finishes":["engrave","cut"],"text":true,"font":"classic","cut":"laser","form":"flat","bleed":0,"gap":2,"qtyTiers":[4,10,25,50,100],"minQty":4,"extras":[{"code":"cork","label":"Cork backing","price":0.09,"per":"cm2","material":"CORK-SHT","use":"area","minutes":0.3}]}'::jsonb, "updatedAt" = now() WHERE "slug" = 'wood-coasters' AND "config" = '{"sizes":[{"label":"Round 90 mm","w":90,"h":90,"round":true},{"label":"Square 95 mm","w":95,"h":95},{"label":"Hexagon 100 mm","w":100,"h":87}],"custom":{"minW":30,"maxW":380,"minH":30,"maxH":380},"materials":["MDF-3","PLY-3"],"finishes":["engrave","cut"],"cut":"laser","form":"flat","bleed":0,"gap":2,"qtyTiers":[4,10,25,50,100],"minQty":4,"extras":[{"code":"cork","label":"Cork backing","price":6,"per":"piece","material":"CORK-90"}]}'::jsonb;
UPDATE "Product" SET "config" = "config" || '{"text":true,"font":"classic"}'::jsonb WHERE "slug" = 'wood-coasters' AND NOT ("config" ? 'text');
INSERT INTO "Product" ("id","slug","name","family","tagline","description","model","shape","hsn","gstRate","leadDays","active","featured","sort","config","updatedAt") VALUES (replace(gen_random_uuid()::text, '-', ''), 'wooden-photo-frames', 'Wooden photo frame', 'FRAMES', 'Your photo in an engraved wooden frame, with names in English or Tamil', 'Upload a photo, choose a pattern and add a name, a date or a message. We print and laminate the photo, laser-cut and engrave the frame, and fit a clear cover. It arrives assembled and ready to gift.', 'FRAME', 'frame', '4414', 5, 3, true, true, 14, '{"sizes":[{"label":"4 × 6 in photo","w":102,"h":152},{"label":"5 × 7 in photo","w":127,"h":178},{"label":"6 × 8 in photo","w":152,"h":203},{"label":"8 × 10 in photo","w":203,"h":254},{"label":"A4 photo","w":210,"h":297},{"label":"12 × 16 in photo","w":300,"h":400}],"custom":null,"materials":["MDF-3","PLY-3"],"finishes":["matte","gloss"],"cut":"laser","form":"flat","bleed":3,"gap":2,"qtyTiers":[1,2,5,10,25,50],"minQty":1,"extras":[{"code":"giftwrap","label":"Gift box and ribbon","price":60,"per":"piece","cost":32}],"frame":{"build":"window","borders":[{"code":"slim","label":"Slim 25 mm","mm":25},{"code":"medium","label":"Medium 35 mm","mm":35},{"code":"wide","label":"Wide 45 mm","mm":45}],"designs":["family","wedding","baby","festival","office","plain"],"windows":["rect","rounded","arch","round","heart"],"mounts":["stand","wall"]}}'::jsonb, now()) ON CONFLICT ("slug") DO NOTHING;
INSERT INTO "Product" ("id","slug","name","family","tagline","description","model","shape","hsn","gstRate","leadDays","active","featured","sort","config","updatedAt") VALUES (replace(gen_random_uuid()::text, '-', ''), 'acrylic-photo-frames', 'Acrylic photo frame', 'FRAMES', 'Your photo floating between two layers of acrylic', 'The photo sits between a clear front and a clear, black, white or gold mirror back, with your names engraved on the front. Choose a table stand or metal wall standoffs.', 'FRAME', 'frame', '3926', 18, 3, true, true, 15, '{"sizes":[{"label":"4 × 6 in photo","w":102,"h":152},{"label":"5 × 7 in photo","w":127,"h":178},{"label":"6 × 8 in photo","w":152,"h":203},{"label":"8 × 10 in photo","w":203,"h":254},{"label":"A4 photo","w":210,"h":297}],"custom":null,"materials":["ACR-3-BLK","ACR-3-CLR","ACR-3-WHT","ACR-3-GLD","ACR-3-SLV"],"finishes":["gloss","matte"],"cut":"laser","form":"flat","bleed":3,"gap":2,"qtyTiers":[1,2,5,10,25,50],"minQty":1,"extras":[{"code":"giftwrap","label":"Gift box and ribbon","price":60,"per":"piece","cost":32}],"frame":{"build":"float","borders":[{"code":"slim","label":"Slim 20 mm","mm":20},{"code":"medium","label":"Medium 30 mm","mm":30},{"code":"wide","label":"Wide 40 mm","mm":40}],"designs":["plain","wedding","baby","family","festival","office"],"windows":["rect","rounded","arch","round","heart"],"mounts":["stand","standoff"]}}'::jsonb, now()) ON CONFLICT ("slug") DO NOTHING;
INSERT INTO "Product" ("id","slug","name","family","tagline","description","model","shape","hsn","gstRate","leadDays","active","featured","sort","config","updatedAt") VALUES (replace(gen_random_uuid()::text, '-', ''), 'collage-photo-frames', 'Collage photo frame', 'FRAMES', 'Four, six or nine photos in one wooden frame', 'One engraved wooden frame with a window for each photo. Good for family walls, farewells, first birthdays and wedding thank-you gifts.', 'FRAME', 'frame', '4414', 5, 4, true, true, 16, '{"sizes":[{"label":"4 photos, 4 × 4 in each","w":100,"h":100,"n":4,"cols":2},{"label":"4 photos, 4 × 6 in each","w":102,"h":152,"n":4,"cols":2},{"label":"6 photos, 4 × 6 in each","w":102,"h":152,"n":6,"cols":3},{"label":"9 photos, 4 × 4 in each","w":100,"h":100,"n":9,"cols":3}],"custom":null,"materials":["MDF-3","PLY-3"],"finishes":["matte","gloss"],"cut":"laser","form":"flat","bleed":3,"gap":2,"qtyTiers":[1,2,5,10,25],"minQty":1,"extras":[{"code":"giftwrap","label":"Gift box and ribbon","price":60,"per":"piece","cost":32}],"frame":{"build":"window","gap":12,"borders":[{"code":"slim","label":"Slim 20 mm","mm":20},{"code":"medium","label":"Medium 28 mm","mm":28}],"designs":["family","wedding","baby","festival","plain"],"windows":["rect","rounded"],"mounts":["wall","stand"]}}'::jsonb, now()) ON CONFLICT ("slug") DO NOTHING;

-- Machines: give each one its role, and replace the Toyocut with the UC400
UPDATE "Machine" SET "role" = 'PRINTER' WHERE "code" = 'OKI-9542';
UPDATE "Machine" SET "role" = 'LAMINATOR' WHERE "code" = 'LAM-380';
UPDATE "Machine" SET "role" = 'GUILLOTINE' WHERE "code" = 'GUILLOTINE';
UPDATE "Machine" SET "role" = 'LASER' WHERE "code" = 'CO2-LASER';
UPDATE "Machine" SET "role" = 'BENCH' WHERE "code" = 'FINISH-BENCH';
UPDATE "Machine" SET "code" = 'UC400', "name" = 'SmartCut UC400 Ultra', "kind" = 'Auto-feed cutter', "role" = 'CUTTER', "specs" = 'Reads camera marks, kiss-cuts labels, cuts stickers and tags to shape, cuts and creases boxes' WHERE "code" = 'TOYOCUT-B13' AND NOT EXISTS (SELECT 1 FROM "Machine" WHERE "code" = 'UC400');
UPDATE "Machine" SET "role" = 'CUTTER' WHERE "role" = 'OTHER' AND "stage" = 'CUT';
UPDATE "Machine" SET "specs" = 'SRA3 and 330 × 1320 mm banner, up to 360 gsm, five toners including white' WHERE "code" = 'OKI-9542' AND "specs" = 'SRA3 and 330 × 1320 mm banner, up to 360 gsm, five toners incl. white';
UPDATE "Machine" SET "specs" = 'Hot and cold lamination, gloss, matte and soft-touch' WHERE "code" = 'LAM-380' AND "specs" = 'Hot and cold lamination, gloss / matte / soft-touch';
UPDATE "Machine" SET "specs" = '80 W, about 900 × 600 mm bed with chiller. Acrylic, MDF, plywood and veg-tan leather. Never PVC or vinyl.' WHERE "code" = 'CO2-LASER' AND "specs" = 'Cuts and engraves acrylic, MDF, ply and leather';
UPDATE "Machine" SET "name" = 'CO2 laser cutter and engraver' WHERE "code" = 'CO2-LASER' AND "name" = 'CO2 laser cutter & engraver';
UPDATE "Machine" SET "specs" = 'Folding and gluing, corner rounder, eyelet punch, pouch labelling, frame assembly' WHERE "code" = 'FINISH-BENCH' AND "specs" = 'Creasing machine, corner cutter, eyelets, string, assembly';

-- Pouch labels are always laminated now: carts and open quotes that said "no lamination" move to matte
UPDATE "CartLine" SET "spec" = jsonb_set("spec", '{finish}', '"matte"') WHERE "productId" IN (SELECT "id" FROM "Product" WHERE "slug" = 'printed-pouches') AND "spec"->>'finish' = 'none';
UPDATE "QuoteLine" SET "spec" = jsonb_set("spec", '{finish}', '"matte"') WHERE "productId" IN (SELECT "id" FROM "Product" WHERE "slug" = 'printed-pouches') AND "spec"->>'finish' = 'none';
