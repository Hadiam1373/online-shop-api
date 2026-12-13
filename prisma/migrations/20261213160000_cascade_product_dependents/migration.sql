ALTER TABLE "cart_items" DROP CONSTRAINT "cart_items_productId_fkey";
ALTER TABLE "cart_items"
ADD CONSTRAINT "cart_items_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "products"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reviews" DROP CONSTRAINT "reviews_productId_fkey";
ALTER TABLE "reviews"
ADD CONSTRAINT "reviews_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "products"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
