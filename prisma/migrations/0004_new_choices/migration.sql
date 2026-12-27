-- New list values get their own migration: Postgres cannot use them in the transaction that adds them.

-- AlterEnum
ALTER TYPE "ProductFamily" ADD VALUE 'FRAMES';

-- AlterEnum
ALTER TYPE "PricingModel" ADD VALUE 'FRAME';

-- AlterEnum
ALTER TYPE "PaymentTerms" ADD VALUE 'ADVANCE';
