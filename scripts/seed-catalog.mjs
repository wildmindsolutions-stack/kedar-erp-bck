/**
 * Production-safe catalogue seed (no demo users / passwords).
 *
 * Seeds categories, units, pre-book products, and delivery areas.
 *
 *   node scripts/seed-catalog.mjs
 *
 * Inside Docker:
 *   docker compose -f docker-compose.prod.yml --env-file .env.production exec api node /tmp/seed-catalog.mjs
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const CATEGORIES = [
  'Grains',
  'Pulses',
  'Flour',
  'Snacks',
  'Spices',
  'Other Agricultural Products',
];

const UNITS = [
  { name: 'Kilogram', symbol: 'kg' },
  { name: 'Quintal', symbol: 'qtl' },
  { name: 'Bag', symbol: 'bag' },
  { name: 'Packet', symbol: 'pkt' },
];

const PREBOOK_PRODUCTS = [
  {
    name: 'Wheat Aata (5 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '5 kg',
    price: 200,
    hsn: '1101',
    gst: 5,
    description:
      'Fresh stone-ground pure whole wheat atta. Soft rotis, rich flavour, 100% natural with no preservatives. 5% tax included.',
  },
  {
    name: 'Wheat Aata (10 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '10 kg',
    price: 380,
    hsn: '1101',
    gst: 5,
    description:
      'Fresh stone-ground pure whole wheat atta in standard 10 kg family pack. Soft rotis every day. 5% tax included.',
  },
  {
    name: 'Wheat Aata (25 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '25 kg',
    price: 900,
    hsn: '1101',
    gst: 5,
    description:
      'Wholesale value 25 kg bag of premium stone-ground whole wheat atta. 5% tax included.',
  },
  {
    name: 'Multigrain Aata (5 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '5 kg',
    price: 260,
    hsn: '1101',
    gst: 5,
    description:
      'Healthy wholesome blend of wheat, chana, jowar, bajra, ragi and methi. High fibre, diabetic-friendly. 5% tax included.',
  },
  {
    name: 'Multigrain Aata (10 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '10 kg',
    price: 520,
    hsn: '1101',
    gst: 5,
    description:
      'Nutrient-dense multigrain atta for daily family wellness in economical 10 kg pack. 5% tax included.',
  },
  {
    name: 'Multigrain Aata (15 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '15 kg',
    price: 780,
    hsn: '1101',
    gst: 5,
    description: '15 kg monthly pack of wholesome farm-fresh multigrain atta. 5% tax included.',
  },
  {
    name: 'Wheat (25 kg)',
    category: 'Grains',
    unit: 'Bag',
    packSize: '25 kg',
    price: 550,
    hsn: '1001',
    gst: 5,
    description:
      'Cleaned, sun-dried bold premium wheat grain. Specially graded for home flour milling and yearly storage. 5% tax included.',
  },
  {
    name: 'Bajra Aata (1 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '1 kg',
    price: 45,
    hsn: '1102',
    gst: 5,
    description:
      'Freshly milled pearl millet flour, gluten-free and packed with natural minerals and iron. 5% tax included.',
  },
  {
    name: 'Bajra Aata (5 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '5 kg',
    price: 220,
    hsn: '1102',
    gst: 5,
    description:
      'Stone-ground 5 kg bajra atta for winter rotlas and nutritious wholesome meals. 5% tax included.',
  },
  {
    name: 'Chanaa Besan (1 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '1 kg',
    price: 90,
    hsn: '1106',
    gst: 5,
    description:
      '100% pure chana dal besan, finely milled, aromatic and unadulterated. Perfect for sweets, pakodas and dhokla. 5% tax included.',
  },
  {
    name: 'Chanaa Besan (2 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '2 kg',
    price: 180,
    hsn: '1106',
    gst: 5,
    description:
      '2 kg pure chana dal besan. Freshly packed, rich natural golden colour and aroma. 5% tax included.',
  },
  {
    name: 'Chanaa Besan (5 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '5 kg',
    price: 450,
    hsn: '1106',
    gst: 5,
    description: '5 kg kitchen pack of pure unadulterated chana dal besan. 5% tax included.',
  },
  {
    name: 'Chanaa Besan (10 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '10 kg',
    price: 890,
    hsn: '1106',
    gst: 5,
    description: '10 kg wholesale pack of premium pure gram flour (besan). 5% tax included.',
  },
  {
    name: 'Chana Dal (2.5 kg)',
    category: 'Pulses',
    unit: 'Bag',
    packSize: '2.5 kg',
    price: 200,
    hsn: '0713',
    gst: 5,
    description:
      'Unpolished premium split chana dal. High protein, naturally sweet flavour, quick cooking. 5% tax included.',
  },
  {
    name: 'Chana Dal (5 kg)',
    category: 'Pulses',
    unit: 'Bag',
    packSize: '5 kg',
    price: 400,
    hsn: '0713',
    gst: 5,
    description: '5 kg pack of carefully sorted and cleaned split chana dal. 5% tax included.',
  },
  {
    name: 'Chana Dal (10 kg)',
    category: 'Pulses',
    unit: 'Bag',
    packSize: '10 kg',
    price: 800,
    hsn: '0713',
    gst: 5,
    description: '10 kg family pack of premium unpolished chana dal. 5% tax included.',
  },
  {
    name: 'Chana Dal (20 kg)',
    category: 'Pulses',
    unit: 'Bag',
    packSize: '20 kg',
    price: 1600,
    hsn: '0713',
    gst: 5,
    description:
      '20 kg wholesale sack of highest grade chana dal directly from Gujarat farms. 5% tax included.',
  },
  {
    name: 'Maiz Aata (5 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '5 kg',
    price: 200,
    hsn: '1102',
    gst: 5,
    description:
      'Traditional stone-ground yellow maize (corn) flour for authentic makki ki roti. Pure, fragrant and wholesome. 5% tax included.',
  },
  {
    name: 'Maiz Aata (10 kg)',
    category: 'Flour',
    unit: 'Bag',
    packSize: '10 kg',
    price: 400,
    hsn: '1102',
    gst: 5,
    description:
      '10 kg pack of pure stone-ground maize atta for authentic traditional taste. 5% tax included.',
  },
];

const DELIVERY_AREAS = [
  { name: 'Dehgam', pincodes: ['382305', '382308'] },
  { name: 'Ahmedabad East', pincodes: ['380024', '380026', '382415'] },
];

async function main() {
  console.log('Seeding catalogue + delivery areas (no demo users)...');

  for (const cat of CATEGORIES) {
    await prisma.productCategory.upsert({
      where: { name: cat },
      update: {},
      create: { name: cat },
    });
  }

  for (const unit of UNITS) {
    await prisma.unit.upsert({
      where: { name: unit.name },
      update: { symbol: unit.symbol },
      create: unit,
    });
  }

  const categories = await prisma.productCategory.findMany();
  const units = await prisma.unit.findMany();
  const catMap = Object.fromEntries(categories.map((c) => [c.name, c.id]));
  const unitMap = Object.fromEntries(units.map((u) => [u.name, u.id]));

  let created = 0;
  let updated = 0;

  for (const p of PREBOOK_PRODUCTS) {
    const data = {
      categoryId: catMap[p.category],
      unitId: unitMap[p.unit],
      price: p.price,
      hsnCode: p.hsn,
      gstRate: p.gst,
      description: p.description,
      packSize: p.packSize,
      prebookEnabled: true,
      isActive: true,
      isDeleted: false,
    };

    const existing = await prisma.product.findFirst({ where: { name: p.name } });
    if (existing) {
      await prisma.product.update({ where: { id: existing.id }, data });
      updated += 1;
    } else {
      await prisma.product.create({ data: { name: p.name, ...data } });
      created += 1;
    }
  }

  for (const area of DELIVERY_AREAS) {
    await prisma.deliveryArea.upsert({
      where: { name: area.name },
      update: { pincodes: area.pincodes, isActive: true },
      create: { name: area.name, pincodes: area.pincodes, isActive: true },
    });
  }

  // Opening stock so the public pre-book page can Add products (inStock requires stock > 0).
  const prebookProducts = await prisma.product.findMany({
    where: { prebookEnabled: true, isActive: true, isDeleted: false },
    select: { id: true, name: true },
  });
  let stockAdded = 0;
  for (const p of prebookProducts) {
    const ledger = await prisma.stockLedger.aggregate({
      where: { productId: p.id },
      _sum: { qtyChange: true },
    });
    const current = Number(ledger._sum.qtyChange ?? 0);
    if (current < 50) {
      await prisma.stockLedger.create({
        data: {
          productId: p.id,
          qtyChange: 50 - current,
          reason: 'ADJUSTMENT',
          notes: 'Opening stock for live pre-book testing',
        },
      });
      stockAdded += 1;
    }
  }

  const fy =
    new Date().getMonth() >= 3
      ? `${new Date().getFullYear()}-${(new Date().getFullYear() + 1).toString().slice(-2)}`
      : `${new Date().getFullYear() - 1}-${new Date().getFullYear().toString().slice(-2)}`;

  await prisma.invoiceSequence.upsert({
    where: { financialYear: fy },
    update: {},
    create: { financialYear: fy, lastNumber: 0 },
  });

  const prebookCount = await prisma.product.count({
    where: { prebookEnabled: true, isActive: true, isDeleted: false },
  });
  const areaCount = await prisma.deliveryArea.count({ where: { isActive: true } });

  console.log(`Products created=${created} updated=${updated}`);
  console.log(`Active prebook products=${prebookCount}`);
  console.log(`Active delivery areas=${areaCount}`);
  console.log(`Opening stock adjusted for ${stockAdded} products`);
  console.log('Done. Public /api/prebook/products should now return in-stock items.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
