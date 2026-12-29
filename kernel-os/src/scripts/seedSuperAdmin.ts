/**
 * SUPER ADMIN SEEDER (Platform HQ Control Plane)
 * Run this once against production MongoDB Atlas to create or reset the HQ platform founder account.
 *
 * Usage:
 *   npx ts-node src/scripts/seedSuperAdmin.ts
 *   npx ts-node src/scripts/seedSuperAdmin.ts --reset-password
 *
 * IMPORTANT: Remove SUPER_ADMIN_* environment variables after running this script.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../core/auth/User';
import HqSession from '../core/hq/HqSession';
import { hashPassword } from '../core/auth/authService';

dotenv.config();

async function seedSuperAdmin() {
  const MONGO_URI = (process.env.MONGO_URI || '').trim();
  const email = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const name = (process.env.SUPER_ADMIN_NAME || 'Platform Owner').trim();
  const password = process.env.SUPER_ADMIN_PASSWORD || '';
  const resetPassword = process.argv.includes('--reset-password');

  if (!MONGO_URI || !email || !password) {
    console.error('MONGO_URI, SUPER_ADMIN_EMAIL, and SUPER_ADMIN_PASSWORD must be set.');
    process.exit(1);
  }

  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB.');

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'SUPER_ADMIN') {
      console.error(
        `Email "${email}" is already registered with role "${existing.role}". Seed aborted for safety.`
      );
      await mongoose.disconnect();
      process.exit(1);
    }

    if (!resetPassword) {
      console.log(
        `Super admin "${email}" already exists. Re-run with --reset-password to sync SUPER_ADMIN_PASSWORD.`
      );
      await mongoose.disconnect();
      return;
    }

    existing.name = name;
    existing.passwordHash = await hashPassword(password);
    existing.isActive = true;
    existing.tenantId = null;
    await existing.save();

    await HqSession.updateMany(
      { ownerUserId: existing._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    console.log(`Super admin password reset and stale HQ sessions revoked for: ${email}`);
    console.log('IMPORTANT: Rotate and remove SUPER_ADMIN_* environment variables from Render now.');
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
    isActive: true,
    maskPhoneNumbers: false,
    canExportCsv: true,
  });

  console.log(`Super admin created: ${name} <${email}>`);
  console.log('IMPORTANT: Remove SUPER_ADMIN_* environment variables from Render now.');

  await mongoose.disconnect();
}

seedSuperAdmin().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
