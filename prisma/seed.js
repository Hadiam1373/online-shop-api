const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  // Create categories
  const boilerParts = await prisma.category.create({
    data: {
      name: "قطعات پکیج و شوفاژ دیواری",
      description: "قطعات و لوازم پکیج دیواری؛ سازگاری را با مدل دستگاه بررسی کنید",
    },
  });

  const plants = await prisma.category.create({
    data: {
      name: "سنسور و قطعات کنترلی",
      description: "حسگرها و قطعات کنترلی پکیج دیواری",
    },
  });

  // Create products
  await prisma.product.createMany({
    data: [
      {
        name: "پمپ سیرکولاتور پکیج",
        description: "نمونهٔ نمایشی محصول؛ سازگاری و شماره فنی را با مدل دستگاه بررسی کنید.",
        price: 1890000,
        discountPrice: 1690000,
        stock: 20,
        images: [],
        categoryId: boilerParts.id,
        attributes: {
          componentType: "پمپ سیرکولاتور",
          compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید",
        },
      },
      {
        name: "برد کنترل پکیج دیواری",
        description: "نمونهٔ نمایشی محصول؛ شماره فنی و سازگاری را با مدل دستگاه بررسی کنید.",
        price: 1250000,
        stock: 30,
        images: [],
        categoryId: boilerParts.id,
        attributes: {
          componentType: "برد کنترل",
          compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید",
        },
      },
      {
        name: "سنسور NTC پکیج",
        description: "نمونهٔ نمایشی محصول؛ مشخصات و اتصالات را با مدل دستگاه بررسی کنید.",
        price: 890000,
        stock: 40,
        images: [],
        categoryId: plants.id,
        attributes: { componentType: "سنسور NTC", compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید" },
      },
    ],
  });

  // Create admin user
  const hashedPassword = await require("bcryptjs").hash("admin123", 12);
  await prisma.user.create({
    data: {
      email: "admin@example.com",
      password: hashedPassword,
      phone: "0912000000",
      role: "ADMIN",
    },
  });

  console.log("Database seeded successfully");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
