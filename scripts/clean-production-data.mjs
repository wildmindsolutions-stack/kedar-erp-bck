/**
 * Wipe transactional / dummy production data. Keeps staff logins.
 *
 * KEEP:
 *   - users + roles + passwords (except e2e.*@kedar.test test accounts)
 *   - products, categories, units
 *   - delivery areas
 *
 * DELETE:
 *   - pre-bookings, sales orders, invoices, deliveries, payments
 *   - customers + website foundation accounts + customer notifications
 *   - stock ledger + production batches
 *   - staff notifications + audit log
 *   - reset invoice / pre-booking number sequences
 *
 * Usage (inside API container):
 *   CONFIRM=YES node /app/scripts/clean-production-data.mjs
 *   CONFIRM=YES RESET_STOCK=50 node /app/scripts/clean-production-data.mjs
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

if (process.env.CONFIRM !== 'YES') {
  console.error('Refusing to run. Set CONFIRM=YES to wipe transactional data.');
  process.exit(1);
}

const resetStock = Number(process.env.RESET_STOCK || '0');

async function countAll() {
  const [
    preBookings,
    salesOrders,
    invoices,
    deliveries,
    payments,
    customers,
    foundationAccounts,
    stockLedger,
    productionBatches,
    notifications,
    auditLogs,
    users,
  ] = await Promise.all([
    prisma.preBooking.count(),
    prisma.salesOrder.count(),
    prisma.invoice.count(),
    prisma.delivery.count(),
    prisma.payment.count(),
    prisma.customer.count(),
    prisma.foundationAccount.count(),
    prisma.stockLedger.count(),
    prisma.productionBatch.count(),
    prisma.notification.count(),
    prisma.auditLog.count(),
    prisma.user.count(),
  ]);
  return {
    preBookings,
    salesOrders,
    invoices,
    deliveries,
    payments,
    customers,
    foundationAccounts,
    stockLedger,
    productionBatches,
    notifications,
    auditLogs,
    users,
  };
}

async function main() {
  console.log('=== Production data clean (keep staff logins) ===');
  const before = await countAll();
  console.log('Before:', before);

  await prisma.$transaction(async (tx) => {
    // Child / dependent rows first
    await tx.preBookingItem.deleteMany();
    await tx.preBooking.deleteMany();

    await tx.delivery.deleteMany();
    await tx.invoiceItem.deleteMany();
    await tx.invoice.deleteMany();
    await tx.orderItem.deleteMany();
    await tx.salesOrder.deleteMany();

    await tx.payment.deleteMany();
    await tx.customerLedger.deleteMany();
    await tx.customerNotification.deleteMany();
    await tx.foundationAccount.deleteMany();
    await tx.customer.deleteMany();

    await tx.stockLedger.deleteMany();
    await tx.productionBatch.deleteMany();

    await tx.notification.deleteMany();
    await tx.auditLog.deleteMany();

    await tx.preBookingSequence.updateMany({ data: { lastNumber: 0 } });
    await tx.invoiceSequence.updateMany({ data: { lastNumber: 0 } });

    // Remove E2E dummy staff only — never touch real users/passwords
    const removed = await tx.user.deleteMany({
      where: { email: { endsWith: '@kedar.test' } },
    });
    console.log(`Removed test users (@kedar.test): ${removed.count}`);
  });

  if (resetStock > 0) {
    const products = await prisma.product.findMany({
      where: { isDeleted: false, isActive: true },
      select: { id: true },
    });
    for (const p of products) {
      await prisma.stockLedger.create({
        data: {
          productId: p.id,
          qtyChange: resetStock,
          reason: 'ADJUSTMENT',
          notes: 'Opening stock after production clean',
        },
      });
    }
    console.log(`Opening stock set to ${resetStock} for ${products.length} products`);
  }

  const after = await countAll();
  console.log('After:', after);
  console.log('Kept: roles, staff users/passwords, products, units, categories, delivery areas');
  console.log('Done.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
