/**
 * Seed Ahmedabad + Gandhinagar delivery areas with district pincodes.
 *
 * - Upserts areas "Ahmedabad" and "Gandhinagar"
 * - Deactivates older test areas (Dehgam, Ahmedabad East) after clearing their pins
 * - One pincode → one area (overlaps assigned to the better-fit district)
 *
 *   node /app/scripts/seed-delivery-areas.mjs
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/** Ahmedabad city + Ahmedabad district (delivery coverage). */
const AHMEDABAD = [
  // City core / west / south / east
  '380001', '380002', '380004', '380005', '380006', '380007', '380008', '380009',
  '380013', '380014', '380015', '380016', '380018', '380019',
  '380021', '380022', '380023', '380024', '380026', '380027', '380028',
  '380050', '380051', '380052', '380054', '380055', '380058', '380059',
  '380060', '380061', '380063',
  // Naroda / Odhav / Vatva / Chandkheda / Ranip / Nikol belt
  '380049', '382330', '382340', '382345', '382350',
  '382405', '382415', '382418', '382424', '382440', '382443', '382445',
  '382449', '382475', '382480', '382481',
  // Daskroi / Sanand / Bavla / Dholka / surrounding AMD district
  '382110', '382115', '382120', '382130', '382140', '382145', '382150',
  '382170', '382210', '382213', '382220', '382225', '382230', '382240',
  '382245', '382250', '382260', '382265',
  '382425', '382427', '382430', '382435', '382455', '382460', '382463',
  '382465', '382470',
];

/** Gandhinagar district: city, Dehgam, Kalol, Mansa. */
const GANDHINAGAR = [
  // Gandhinagar city / nearby
  '382007', '382010', '382016', '382021', '382028', '382030',
  '382041', '382042', '382044', '382045',
  '382055',
  // Adalaj / Koba / Raysan belt
  '382421', '382422', '382423', '382426', '382428',
  // Dehgam taluka
  '382305', '382308', '382315', '382320', '382321', '382355', '382433',
  // Gandhinagar rural
  '382610', '382620', '382630', '382640', '382650',
  // Kalol
  '382721', '382722', '382725', '382729', '382735', '382740',
  // Mansa
  '382810', '382835', '382845', '382855',
  '384441',
];

const OLD_AREAS = ['Dehgam', 'Ahmedabad East'];

function uniq(list) {
  return [...new Set(list.map((p) => String(p).trim()).filter((p) => /^[1-9]\d{5}$/.test(p)))].sort();
}

async function main() {
  const ahmedabad = uniq(AHMEDABAD);
  const gandhinagar = uniq(GANDHINAGAR);

  const overlap = ahmedabad.filter((p) => gandhinagar.includes(p));
  if (overlap.length) {
    throw new Error(`Pincode overlap between areas: ${overlap.join(', ')}`);
  }

  console.log(`Ahmedabad pins: ${ahmedabad.length}`);
  console.log(`Gandhinagar pins: ${gandhinagar.length}`);

  // Free pincodes held by old test areas so upserts cannot clash
  for (const name of OLD_AREAS) {
    const old = await prisma.deliveryArea.findUnique({ where: { name } });
    if (old) {
      await prisma.deliveryArea.update({
        where: { id: old.id },
        data: { pincodes: [], isActive: false },
      });
      console.log(`Deactivated old area: ${name}`);
    }
  }

  // Clear any other active area that still holds these pins
  const allPins = [...ahmedabad, ...gandhinagar];
  const others = await prisma.deliveryArea.findMany({
    where: {
      isActive: true,
      name: { notIn: ['Ahmedabad', 'Gandhinagar'] },
      pincodes: { hasSome: allPins },
    },
  });
  for (const area of others) {
    const remaining = area.pincodes.filter((p) => !allPins.includes(p));
    await prisma.deliveryArea.update({
      where: { id: area.id },
      data: {
        pincodes: remaining,
        isActive: remaining.length > 0,
      },
    });
    console.log(`Cleared overlapping pins from: ${area.name}`);
  }

  await prisma.deliveryArea.upsert({
    where: { name: 'Ahmedabad' },
    update: { pincodes: ahmedabad, isActive: true },
    create: { name: 'Ahmedabad', pincodes: ahmedabad, isActive: true },
  });
  await prisma.deliveryArea.upsert({
    where: { name: 'Gandhinagar' },
    update: { pincodes: gandhinagar, isActive: true },
    create: { name: 'Gandhinagar', pincodes: gandhinagar, isActive: true },
  });

  const active = await prisma.deliveryArea.findMany({
    where: { isActive: true },
    select: { name: true, pincodes: true },
    orderBy: { name: 'asc' },
  });
  console.log('Active areas:');
  for (const a of active) {
    console.log(`  ${a.name}: ${a.pincodes.length} pincodes`);
  }
  console.log('Done.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
