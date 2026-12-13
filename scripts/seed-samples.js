require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const SALT_ROUNDS = parseInt(process.env.SALT_ROUNDS || "12");

  // 1) User (ensure via upsert on phone to avoid unique constraint errors)
  const hashed = await bcrypt.hash("admin123", SALT_ROUNDS);
  let user = await prisma.user.upsert({
    where: { phone: "0912000000" },
    update: {
      email: "admin@example.com",
      password: hashed,
      address: "Tehran, Iran",
      role: "ADMIN",
    },
    create: {
      email: "admin@example.com",
      password: hashed,
      phone: "0912000000",
      address: "Tehran, Iran",
      role: "ADMIN",
    },
  });
  console.log("Ensured admin user:", user.email || user.phone);

  // 2) OTP
  let otp = await prisma.otpCode.findFirst({ where: { phone: user.phone } });
  if (!otp) {
    otp = await prisma.otpCode.create({
      data: {
        phone: user.phone,
        code: "123456",
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        userId: user.id,
      },
    });
    console.log("Created OTP for", user.phone);
  }

  // 3) Refresh token
  let rt = await prisma.refreshToken.findFirst({ where: { userId: user.id } });
  if (!rt) {
    rt = await prisma.refreshToken.create({
      data: {
        token: "refresh_token_example",
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    console.log("Created refresh token");
  }

  // 4) Category
  let category = await prisma.category.findFirst({
    where: { name: "قطعات پکیج و شوفاژ دیواری" },
  });
  if (!category) {
    category = await prisma.category.create({
      data: {
        name: "قطعات پکیج و شوفاژ دیواری",
        description: "قطعات پکیج دیواری؛ سازگاری را با مدل دستگاه بررسی کنید",
      },
    });
    console.log("Created category قطعات پکیج و شوفاژ دیواری");
  }

  let controlsCategory = await prisma.category.findFirst({
    where: { name: "سنسور و قطعات کنترلی" },
  });
  if (!controlsCategory) {
    controlsCategory = await prisma.category.create({
      data: {
        name: "سنسور و قطعات کنترلی",
        description: "حسگرها و قطعات کنترلی پکیج دیواری",
      },
    });
    console.log("Created category سنسور و قطعات کنترلی");
  }

  // 5) Product
  let product = await prisma.product.findFirst({
    where: { name: "پمپ سیرکولاتور پکیج" },
  });
  if (!product) {
    product = await prisma.product.create({
      data: {
        name: "پمپ سیرکولاتور پکیج",
        description: "نمونهٔ نمایشی محصول؛ سازگاری و شماره فنی را با مدل دستگاه بررسی کنید.",
        price: 1890000,
        discountPrice: 1690000,
        stock: 20,
        images: [],
        categoryId: category.id,
        attributes: {
          componentType: "پمپ سیرکولاتور",
          compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید",
        },
      },
    });
    console.log("Created product پمپ سیرکولاتور پکیج");
  }

  // 6) Coupon
  let coupon = await prisma.coupon
    .findUnique({ where: { code: "SUMMER10" } })
    .catch(() => null);
  if (!coupon) {
    coupon = await prisma.coupon.create({
      data: {
        code: "SUMMER10",
        discountType: "PERCENTAGE",
        discountValue: 10.0,
        expirationDate: new Date("2026-09-01T00:00:00.000Z"),
        usageLimit: 100,
      },
    });
    console.log("Created coupon SUMMER10");
  }

  // 7) Review
  let review = await prisma.review.findFirst({
    where: { userId: user.id, productId: product.id },
  });
  if (!review) {
    review = await prisma.review.create({
      data: {
        userId: user.id,
        productId: product.id,
        rating: 5,
        comment: "نمونهٔ نظر برای فروشگاه قطعات پکیج.",
      },
    });
    console.log("Created review");
  }

  // 8) Cart & CartItem
  let cart = await prisma.cart.findFirst({ where: { userId: user.id } });
  if (!cart) {
    cart = await prisma.cart.create({ data: { userId: user.id } });
    console.log("Created cart");
  }

  let cartItem = await prisma.cartItem.findFirst({
    where: { cartId: cart.id, productId: product.id },
  });
  if (!cartItem) {
    cartItem = await prisma.cartItem.create({
      data: {
        cartId: cart.id,
        productId: product.id,
        quantity: 2,
        price: product.discountPrice || product.price,
      },
    });
    console.log("Created cart item");
  }

  // 9) Order, OrderItem, Payment
  let existingOrder = await prisma.order.findFirst({
    where: { userId: user.id },
  });
  if (!existingOrder) {
    const subtotal = (product.discountPrice || product.price) * 2;
    const tax = subtotal * 0.1;
    const total = subtotal + tax;

    const order = await prisma.order.create({
      data: {
        userId: user.id,
        total,
        status: "PENDING",
        orderItems: {
          create: [
            {
              productId: product.id,
              quantity: 2,
              price: product.discountPrice || product.price,
            },
          ],
        },
      },
      include: { orderItems: true },
    });

    await prisma.payment.create({
      data: {
        orderId: order.id,
        amount: total,
        status: "SUCCESS",
        transactionId: "txn_123456",
      },
    });
    console.log("Created order and payment");
  } else {
    console.log("Order already exists for user");
  }

  // 10) Additional sample orders
  const orderStatuses = ["PENDING", "PAID", "SHIPPED", "DELIVERED"];
  for (let i = 0; i < 3; i++) {
    const existsOrder = await prisma.order.findFirst({
      where: {
        userId: user.id,
        createdAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000 * (i + 1)),
          lt: new Date(Date.now() - 24 * 60 * 60 * 1000 * i),
        },
      },
    });

    if (!existsOrder) {
      const quantity = Math.floor(Math.random() * 3) + 1;
      const basePrice = product.discountPrice || product.price;
      const subtotal = basePrice * quantity;
      const discount = i % 2 === 0 ? subtotal * 0.05 : 0;
      const tax = (subtotal - discount) * 0.1;
      const total = subtotal - discount + tax;

      const sampleOrder = await prisma.order.create({
        data: {
          userId: user.id,
          total,
          status: orderStatuses[i % orderStatuses.length],
          createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000 * (i + 1)),
          orderItems: {
            create: [
              {
                productId: product.id,
                quantity,
                price: basePrice,
              },
            ],
          },
        },
      });

      await prisma.payment.create({
        data: {
          orderId: sampleOrder.id,
          amount: total,
          status: i % 2 === 0 ? "SUCCESS" : "FAILURE",
          transactionId: `txn_sample_${i + 1}`,
        },
      });
    }
  }
  console.log("Created sample orders");

  // 11) Wishlist
  let existingWishlist = await prisma.wishlist.findFirst({
    where: { userId: user.id, productId: product.id },
  });
  if (!existingWishlist) {
    await prisma.wishlist.create({
      data: {
        userId: user.id,
        productId: product.id,
      },
    });
    console.log("Added product to wishlist");
  } else {
    console.log("Product already in wishlist");
  }

  // Add more products to wishlist
  let product2 = await prisma.product.findFirst({
    where: { name: "شیر سه‌راهه پکیج" },
  });
  if (!product2) {
    product2 = await prisma.product.create({
      data: {
        name: "شیر سه‌راهه پکیج",
        description: "نمونهٔ نمایشی محصول؛ شماره فنی و سازگاری را با مدل دستگاه بررسی کنید.",
        price: 2490000,
        discountPrice: 2290000,
        stock: 18,
        images: [],
        categoryId: category.id,
        attributes: {
          componentType: "شیر سه‌راهه",
          compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید",
        },
      },
    });
  }

  let wishlistItem2 = await prisma.wishlist.findFirst({
    where: { userId: user.id, productId: product2.id },
  });
  if (!wishlistItem2) {
    await prisma.wishlist.create({
      data: {
        userId: user.id,
        productId: product2.id,
      },
    });
    console.log("Added شیر سه‌راهه پکیج to wishlist");
  }

  // Add product 3 - Control board
  let product3 = await prisma.product.findFirst({
    where: { name: "برد کنترل پکیج دیواری" },
  });
  if (!product3) {
    product3 = await prisma.product.create({
      data: {
        name: "برد کنترل پکیج دیواری",
        description: "نمونهٔ نمایشی محصول؛ شماره فنی و سازگاری را با مدل دستگاه بررسی کنید.",
        price: 1250000,
        discountPrice: 1150000,
        stock: 30,
        images: [],
        categoryId: category.id,
        attributes: {
          componentType: "برد کنترل",
          compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید",
        },
      },
    });
  }

  let wishlistItem3 = await prisma.wishlist.findFirst({
    where: { userId: user.id, productId: product3.id },
  });
  if (!wishlistItem3) {
    await prisma.wishlist.create({
      data: {
        userId: user.id,
        productId: product3.id,
      },
    });
    console.log("Added برد کنترل پکیج به wishlist");
  }

  // Add product 4 - NTC sensor
  let product4 = await prisma.product.findFirst({
    where: { name: "سنسور NTC پکیج" },
  });
  if (!product4) {
    product4 = await prisma.product.create({
      data: {
        name: "سنسور NTC پکیج",
        description: "نمونهٔ نمایشی محصول؛ مشخصات و اتصالات را با مدل دستگاه بررسی کنید.",
        price: 890000,
        discountPrice: 790000,
        stock: 40,
        images: [],
        categoryId: controlsCategory.id,
        attributes: { componentType: "سنسور NTC", compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید" },
      },
    });
  }

  let wishlistItem4 = await prisma.wishlist.findFirst({
    where: { userId: user.id, productId: product4.id },
  });
  if (!wishlistItem4) {
    await prisma.wishlist.create({
      data: {
        userId: user.id,
        productId: product4.id,
      },
    });
    console.log("Added سنسور NTC پکیج to wishlist");
  }

  // Add product 5 - Boiler fan
  let product5 = await prisma.product.findFirst({
    where: { name: "فن پکیج دیواری" },
  });
  if (!product5) {
    product5 = await prisma.product.create({
      data: {
        name: "فن پکیج دیواری",
        description: "نمونهٔ نمایشی محصول؛ شماره فنی و سازگاری را با مدل دستگاه بررسی کنید.",
        price: 1390000,
        discountPrice: 1290000,
        stock: 35,
        images: [],
        categoryId: category.id,
        attributes: { componentType: "فن", compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید" },
      },
    });
  }

  let wishlistItem5 = await prisma.wishlist.findFirst({
    where: { userId: user.id, productId: product5.id },
  });
  if (!wishlistItem5) {
    await prisma.wishlist.create({
      data: {
        userId: user.id,
        productId: product5.id,
      },
    });
    console.log("Added فن پکیج دیواری to wishlist");
  }

  // Add product 6 - Pressure switch
  let product6 = await prisma.product.findFirst({
    where: { name: "پرشر سوئیچ پکیج" },
  });
  if (!product6) {
    product6 = await prisma.product.create({
      data: {
        name: "پرشر سوئیچ پکیج",
        description: "نمونهٔ نمایشی محصول؛ شماره فنی و سازگاری را با مدل دستگاه بررسی کنید.",
        price: 1990000,
        discountPrice: 1890000,
        stock: 16,
        images: [],
        categoryId: category.id,
        attributes: {
          componentType: "پرشر سوئیچ",
          compatibility: "پیش از سفارش با مدل دستگاه تطبیق دهید",
        },
      },
    });
  }

  let wishlistItem6 = await prisma.wishlist.findFirst({
    where: { userId: user.id, productId: product6.id },
  });
  if (!wishlistItem6) {
    await prisma.wishlist.create({
      data: {
        userId: user.id,
        productId: product6.id,
      },
    });
    console.log("Added پرشر سوئیچ پکیج to wishlist");
  }

  console.log("Seeding complete");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
