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

  let defaultCategory = await prisma.category.findFirst({
    where: { name: "قطعات پکیج و شوفاژ دیواری" },
  });

  if (!defaultCategory) {
    defaultCategory = await prisma.category.create({
      data: {
        name: "قطعات پکیج و شوفاژ دیواری",
        description: "قطعات و لوازم پکیج دیواری",
      },
    });
  }

  const categoryCache = new Map([[defaultCategory.name, defaultCategory]]);
  for (const product of scrapedProducts) {
    const categoryName =
      typeof product.category === "string" && product.category.trim()
        ? product.category.trim()
        : defaultCategory.name;

    if (!categoryCache.has(categoryName)) {
      let category = await prisma.category.findFirst({ where: { name: categoryName } });
      if (!category) {
        category = await prisma.category.create({
          data: {
            name: categoryName,
            description: `محصولات دسته ${categoryName}`,
          },
        });
      }
      categoryCache.set(categoryName, category);
    }
  }

  const existingProducts = await prisma.product.findMany({
    select: { id: true, name: true, stock: true, attributes: true },
  });

  let created = 0;
  let updated = 0;
  let availabilityNormalized = 0;

  const updatedCategoryIds = new Set();

  await prisma.$transaction(async (transaction) => {
    for (const product of scrapedProducts) {
      if (!product.name) continue;
      if (product.original_price === null || product.original_price === undefined) continue;

      const categoryName =
        typeof product.category === "string" && product.category.trim()
          ? product.category.trim()
          : defaultCategory.name;
      const category = categoryCache.get(categoryName) || defaultCategory;
      updatedCategoryIds.add(category.id);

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
        category: categoryName,
        originalPrice: product.original_price,
        discountPercentage: product.discount_percentage || null,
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
            price: product.original_price,
            discountPrice: product.discount_price || null,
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
            price: product.original_price,
            discountPrice: product.discount_price || null,
            stock: 1,
            images,
            categoryId: category.id,
            attributes,
          },
        });
        created += 1;
      }
    }

    for (const categoryId of updatedCategoryIds) {
      const normalized = await transaction.product.updateMany({
        where: {
          categoryId,
          stock: 0,
        },
        data: {
          stock: 1,
        },
      });
      availabilityNormalized += normalized.count;
    }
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
