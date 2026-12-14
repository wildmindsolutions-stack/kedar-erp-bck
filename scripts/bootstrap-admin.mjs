/**
 * One-time production bootstrap: ensure Owner role + admin user exist.
 *
 *   DATABASE_URL=... node scripts/bootstrap-admin.mjs
 *
 * Env:
 *   BOOTSTRAP_EMAIL (default admin@kedarenterprise.com)
 *   BOOTSTRAP_PASSWORD (required in production)
 *   BOOTSTRAP_NAME (default Admin User)
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const email = (process.env.BOOTSTRAP_EMAIL || 'admin@kedarenterprise.com').trim().toLowerCase();
const password = process.env.BOOTSTRAP_PASSWORD || '';
const name = process.env.BOOTSTRAP_NAME || 'Admin User';

if (!password || password.length < 10) {
  console.error('Set BOOTSTRAP_PASSWORD to a strong password (10+ chars).');
  process.exit(1);
}

async function main() {
  let role = await prisma.role.findFirst({ where: { name: 'Owner' } });
  if (!role) {
    role = await prisma.role.create({
      data: { name: 'Owner', permissions: ['*'], isActive: true },
    });
    console.log('Created Owner role');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, name, roleId: role.id, isActive: true },
    create: { email, name, passwordHash, roleId: role.id, isActive: true },
  });
  console.log(`Admin ready: ${user.email} (id ${user.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
