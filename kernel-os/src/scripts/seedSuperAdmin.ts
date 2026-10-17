/**
 * SUPER ADMIN SEEDER
 * Run this ONCE to create the platform super admin account.
 * Usage: ts-node src/scripts/seedSuperAdmin.ts
 * 
 * ️  DELETE or REMOVE the SUPER_ADMIN_* env vars after running this script.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../core/auth/User';
import { hashPassword } from '../core/auth/authService';

dotenv.config();

async function seedSuperAdmin() {
  const MONGO_URI = process.env.MONGO_URI!;
  const email = process.env.SUPER_ADMIN_EMAIL;
  const name = process.env.SUPER_ADMIN_NAME;
  const password = process.env.SUPER_ADMIN_PASSWORD;

  if (!email || !name || !password) {
    console.error(' SUPER_ADMIN_EMAIL, SUPER_ADMIN_NAME, SUPER_ADMIN_PASSWORD must be set in .env');
    process.exit(1);
  }

  await mongoose.connect(MONGO_URI);
  console.log(' Connected to MongoDB.');

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role === 'SUPER_ADMIN') {
      console.log(`️  Super admin "${email}" already exists. Skipping seed.`);
    } else {
      console.error(` Email "${email}" is registered as a different role: ${existing.role}. Seed aborted.`);
    }
    await mongoose.disconnect();
    return;
  }

  const passwordHash = await hashPassword(password);
  await User.create({
    name,
    email,
    passwordHash,
    tenantId: null,
    role: 'SUPER_ADMIN',
    isActive: true
  });

  console.log(` Super admin created: ${name} <${email}>`);
  console.log('️  IMPORTANT: Remove SUPER_ADMIN_* environment variables from your .env now!');

  await mongoose.disconnect();
}

seedSuperAdmin().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
