ALTER TABLE "orders"
ADD COLUMN "houseNumber" TEXT,
ADD COLUMN "floor" TEXT,
ADD COLUMN "unit" TEXT;

ALTER TABLE "users"
ADD COLUMN "houseNumber" TEXT,
ADD COLUMN "floor" TEXT,
ADD COLUMN "unit" TEXT;
