-- CreateEnum
CREATE TYPE "RegistrationFeeStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'PAID', 'WAIVED');

-- AlterEnum
ALTER TYPE "PaymentPurpose" ADD VALUE 'REGISTRATION';

-- AlterEnum
ALTER TYPE "LedgerAccount" ADD VALUE 'PLATFORM_REGISTRATION_FEE_REVENUE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "registrationFeeStatus" "RegistrationFeeStatus" NOT NULL DEFAULT 'NOT_REQUIRED';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "registrationFeeId" UUID;

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "registrationFeeId" UUID;

-- CreateTable
CREATE TABLE "registration_fees" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "userType" "UserType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "vatAmount" DECIMAL(14,2) NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'AED',
    "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
    "idempotencyKey" TEXT NOT NULL,
    "paidAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "registration_fees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "registration_fees_idempotencyKey_key" ON "registration_fees"("idempotencyKey");

-- CreateIndex
CREATE INDEX "registration_fees_userId_status_idx" ON "registration_fees"("userId", "status");

-- CreateIndex
CREATE INDEX "payments_registrationFeeId_idx" ON "payments"("registrationFeeId");

-- AddForeignKey
ALTER TABLE "registration_fees" ADD CONSTRAINT "registration_fees_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_registrationFeeId_fkey" FOREIGN KEY ("registrationFeeId") REFERENCES "registration_fees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey (invoice → registration fee)
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_registrationFeeId_fkey" FOREIGN KEY ("registrationFeeId") REFERENCES "registration_fees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A payment belongs to exactly one purpose: an order, a contact unlock or a registration fee.
ALTER TABLE payments DROP CONSTRAINT payments_single_purpose;
ALTER TABLE payments ADD CONSTRAINT payments_single_purpose CHECK (
  (CASE WHEN "orderId" IS NULL THEN 0 ELSE 1 END)
  + (CASE WHEN "contactPurchaseId" IS NULL THEN 0 ELSE 1 END)
  + (CASE WHEN "registrationFeeId" IS NULL THEN 0 ELSE 1 END) = 1
);
ALTER TABLE registration_fees ADD CONSTRAINT registration_fees_amounts CHECK (amount > 0 AND "vatAmount" >= 0 AND "totalAmount" = amount + "vatAmount");
-- At most one paid registration fee per user.
CREATE UNIQUE INDEX registration_fees_one_paid_per_user ON registration_fees ("userId") WHERE status = 'SUCCEEDED';
