const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

function isSameSource(attributes, product) {
  if (!attributes || typeof attributes !== "object") return false;
  if (product.product_id && attributes.sourceProductId === product.product_id) return true;
  if (product.url && attributes.sourceUrl === product.url) return true;
  return false;
}

async function main() {
  const payloadPath = process.argv[2];
  if (!payloadPath) throw new Error("Missing scraper payload path");

  const payload = JSON.parse(fs.readFileSync(payloadPath, "utf8"));
  const scrapedProducts = Array.isArray(payload.products) ? payload.products : [];

  let category = await prisma.category.findFirst({
    where: { name: "قطعات پکیج و شوفاژ دیواری" },
  });

  if (!category) {
    category = await prisma.category.create({
      data: {
        name: "قطعات پکیج و شوفاژ دیواری",
        description: "قطعات و لوازم پکیج دیواری",
      },
    });
  }

  const existingProducts = await prisma.product.findMany({
    select: { id: true, name: true, stock: true, attributes: true },
  });

  let created = 0;
  let updated = 0;
  let availabilityNormalized = 0;

  await prisma.$transaction(async (transaction) => {
    for (const product of scrapedProducts) {
      if (!product.name) continue;
      if (product.price === null || product.price === undefined) continue;

      const existing = existingProducts.find((candidate) =>
        isSameSource(candidate.attributes, product) ||
        candidate.name === product.name
      );

      const existingAttributes =
        existing && existing.attributes && typeof existing.attributes === "object"
          ? existing.attributes
          : {};

      const attributes = {
        ...existingAttributes,
        brand: product.brand || existingAttributes.brand || null,
        sourceProductId: product.product_id || existingAttributes.sourceProductId || null,
        sourceUrl: product.url || existingAttributes.sourceUrl || null,
        sourceName: "appbthc.ir",
      };

      const images =
        product.image && typeof product.image === "string"
          ? [product.image]
          : [];

      if (existing) {
        await transaction.product.update({
          where: { id: existing.id },
          data: {
            name: product.name,
            description: product.description || null,
            price: product.price,
            stock: existing.stock > 0 ? existing.stock : 1,
            images,
            categoryId: category.id,
            attributes,
          },
        });
        updated += 1;
      } else {
        await transaction.product.create({
          data: {
            name: product.name,
            description: product.description || null,
            price: product.price,
            stock: 1,
            images,
            categoryId: category.id,
            attributes,
          },
        });
        created += 1;
      }
    }

    const normalized = await transaction.product.updateMany({
      where: {
        categoryId: category.id,
        stock: 0,
      },
      data: {
        stock: 1,
      },
    });
    availabilityNormalized = normalized.count;
  });

  console.log(
    `Database sync complete: ${created} created, ${updated} updated, ${availabilityNormalized} stock values normalized.`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
