require("dotenv").config();
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const categories = [
  {
    name: "پمپ و قطعات هیدرولیک",
    description:
      "انواع پمپ سیرکولاتور، پرشر سوئیچ و قطعات گردش آب پکیج دیواری. پیش از سفارش، شماره فنی و سازگاری با مدل دستگاه را بررسی کنید.",
    image: "/image/categories/pump-hydraulics.svg",
  },
  {
    name: "برد و قطعات الکترونیکی",
    description:
      "برد کنترل و قطعات الکترونیکی پکیج دیواری. مدل کامل دستگاه و کد فنی برد را با مشخصات محصول تطبیق دهید.",
    image: "/image/categories/control-board.svg",
  },
  {
    name: "مبدل حرارتی و آب‌بندی",
    description:
      "مبدل‌های حرارتی و قطعات آب‌بندی مرتبط با مدار آب گرم و گرمایش. ابعاد، اتصالات و مدل سازگار را پیش از خرید بررسی کنید.",
    image: "/image/categories/heat-exchanger.svg",
  },
  {
    name: "شیر گاز و شیرآلات",
    description:
      "شیر گاز، شیر سه‌راهه و دیگر شیرهای پکیج دیواری. انتخاب و نصب قطعات گاز و آب را به سرویس‌کار مجاز بسپارید.",
    image: "/image/categories/gas-valves.svg",
  },
  {
    name: "سنسور، پرشر و فلوسوئیچ",
    description:
      "سنسورهای NTC، پرشر سوئیچ و فلوسوئیچ برای پایش عملکرد پکیج. نوع اتصال و مشخصات فنی را با قطعهٔ دستگاه خود تطبیق دهید.",
    image: "/image/categories/sensors-switches.svg",
  },
  {
    name: "فن، دودکش و قطعات احتراق",
    description:
      "فن، قطعات دودکش و اجزای مرتبط با احتراق پکیج دیواری. نصب و سرویس این قطعات ایمنی را تحت تأثیر قرار می‌دهد و باید توسط متخصص انجام شود.",
    image: "/image/categories/fan-flue.svg",
  },
  {
    name: "منبع انبساط و مدار گرمایش",
    description:
      "منبع انبساط و قطعات مرتبط با مدار گرمایش پکیج. ظرفیت، فشار کاری و سازگاری با مدل دستگاه را پیش از سفارش بررسی کنید.",
    image: "/image/categories/expansion-vessel.svg",
  },
  {
    name: "اتصالات، فیلتر و لوازم نصب",
    description:
      "فیلترها، اتصالات و لوازم نصب موردنیاز برای پکیج دیواری. اندازه و نوع اتصال موردنیاز را با دستگاه و لوله‌کشی تطبیق دهید.",
    image: "/image/categories/fittings-filters.svg",
  },
];

async function main() {
  for (const data of categories) {
    const existing = await prisma.category.findFirst({
      where: { name: data.name },
    });

    if (existing) {
      await prisma.category.update({
        where: { id: existing.id },
        data,
      });
      console.log(`Updated category: ${data.name}`);
    } else {
      await prisma.category.create({ data });
      console.log(`Created category: ${data.name}`);
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
