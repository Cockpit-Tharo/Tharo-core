import mongoose from 'mongoose';
import { DemoDatasetSize, normalizeDemoSize } from '../tenant/Tenant';
import { seedSharedOsMessaging } from './sharedOsSeed';
import Customer from '../messaging/Customer';
import DentalBranch from '../../models/dental/DentalBranch';
import DentalRole from '../../models/dental/DentalRole';
import DentalStaff from '../../models/dental/DentalStaff';
import DentalChair from '../../models/dental/DentalChair';
import DentalService from '../../models/dental/DentalService';
import DentalInventoryItem from '../../models/dental/DentalInventoryItem';
import DentalAppointment from '../../models/dental/DentalAppointment';
import DentalInvoice from '../../models/dental/DentalInvoice';
import DentalToothRecord from '../../models/dental/DentalToothRecord';
import DentalTreatmentPlan from '../../models/dental/DentalTreatmentPlan';
import DentalPrescription from '../../models/dental/DentalPrescription';
import DentalLabVendor from '../../models/dental/DentalLabVendor';
import DentalLabOrder from '../../models/dental/DentalLabOrder';
import DentalExpense from '../../models/dental/DentalExpense';
import DentalInsuranceClaim from '../../models/dental/DentalInsuranceClaim';
import DentalStockTransfer from '../../models/dental/DentalStockTransfer';
import DentalClinicalMedia from '../../models/dental/DentalClinicalMedia';
import DentalConsentForm from '../../models/dental/DentalConsentForm';
import DentalSterilizationCycle from '../../models/dental/DentalSterilizationCycle';
import DentalHoliday from '../../models/dental/DentalHoliday';
import DentalAttendance from '../../models/dental/DentalAttendance';
import DentalPayroll from '../../models/dental/DentalPayroll';
import DentalAuditLog, { DentalAuditAction, DentalAuditEntityType } from '../../models/dental/DentalAuditLog';

export interface DentalSeedSummary {
  size: DemoDatasetSize;
  branchesCount: number;
  staffCount: number;
  chairsCount: number;
  servicesCount: number;
  inventoryCount: number;
  appointmentsCount: number;
  invoicesCount: number;
  patientsCount: number;
  toothRecordsCount: number;
  treatmentPlansCount: number;
  prescriptionsCount: number;
  vendorsCount: number;
  labOrdersCount: number;
  expensesCount: number;
  claimsCount: number;
  transfersCount: number;
  mediaCount: number;
  consentsCount: number;
  sterilizationCount: number;
  holidaysCount: number;
  attendanceCount: number;
  payrollCount: number;
  auditLogsCount: number;
}

export async function seedDentalDataset(
  tenantId: string,
  rawSize: DemoDatasetSize = 'medium',
  reset = true
): Promise<DentalSeedSummary> {
  const size = normalizeDemoSize(rawSize, 'medium');
  const targetCount = size === 'medium' ? 10 : 100;

  if (reset) {
    await Promise.all([
      DentalBranch.deleteMany({ tenantId }),
      DentalRole.deleteMany({ tenantId }),
      DentalStaff.deleteMany({ tenantId }),
      DentalChair.deleteMany({ tenantId }),
      DentalService.deleteMany({ tenantId }),
      DentalInventoryItem.deleteMany({ tenantId }),
      DentalAppointment.deleteMany({ tenantId }),
      DentalInvoice.deleteMany({ tenantId }),
      DentalToothRecord.deleteMany({ tenantId }),
      DentalTreatmentPlan.deleteMany({ tenantId }),
      DentalPrescription.deleteMany({ tenantId }),
      DentalLabVendor.deleteMany({ tenantId }),
      DentalLabOrder.deleteMany({ tenantId }),
      DentalExpense.deleteMany({ tenantId }),
      DentalInsuranceClaim.deleteMany({ tenantId }),
      DentalStockTransfer.deleteMany({ tenantId }),
      DentalClinicalMedia.deleteMany({ tenantId }),
      DentalConsentForm.deleteMany({ tenantId }),
      DentalSterilizationCycle.deleteMany({ tenantId }),
      DentalHoliday.deleteMany({ tenantId }),
      DentalAttendance.deleteMany({ tenantId }),
      DentalPayroll.deleteMany({ tenantId }),
      DentalAuditLog.deleteMany({ tenantId })
    ]);
  }

  // 1. Seed Shared OS Customers/Messages/Templates/Campaigns/Workflows/Roles (0 / 10 / 100 each)
  await seedSharedOsMessaging(tenantId, 'dental', size, reset);

  if (size === 'no_data') {
    return {
      size,
      branchesCount: 0,
      staffCount: 0,
      chairsCount: 0,
      servicesCount: 0,
      inventoryCount: 0,
      appointmentsCount: 0,
      invoicesCount: 0,
      patientsCount: 0,
      toothRecordsCount: 0,
      treatmentPlansCount: 0,
      prescriptionsCount: 0,
      vendorsCount: 0,
      labOrdersCount: 0,
      expensesCount: 0,
      claimsCount: 0,
      transfersCount: 0,
      mediaCount: 0,
      consentsCount: 0,
      sterilizationCount: 0,
      holidaysCount: 0,
      attendanceCount: 0,
      payrollCount: 0,
      auditLogsCount: 0
    };
  }

  // Resolve Dental Customers (phone prefix +91981000...)
  const custQuery: any = {
    $and: [
      mongoose.Types.ObjectId.isValid(tenantId)
        ? { tenantId: new mongoose.Types.ObjectId(tenantId) }
        : {},
      { 'customFields.vertical': 'dental' }
    ]
  };
  const dentalCustomers = await Customer.find(custQuery).sort({ phone: 1 }).lean();
  const findCust = (idx: number) => {
    if (dentalCustomers.length === 0) {
      return {
        id: new mongoose.Types.ObjectId().toString(),
        name: `Patient ${idx + 1}`,
        phone: `+91981000${String(1001 + idx).padStart(4, '0')}`
      };
    }
    const c: any = dentalCustomers[idx % dentalCustomers.length];
    return {
      id: String(c._id),
      name: String(c.name || `Patient ${idx + 1}`),
      phone: String(c.phone || `+91981000${String(1001 + idx).padStart(4, '0')}`)
    };
  };
  const findCustId = (phone: string, fallbackIndex = 0): string => {
    const found = dentalCustomers.find((c: any) => c.phone === phone);
    if (found) return String(found._id);
    return findCust(fallbackIndex).id;
  };

  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const monthStr = now.toISOString().slice(0, 7);
  const slotDate = (dayOffset: number, hr: number, mn: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hr, mn, 0, 0);
    return d;
  };

  // All operational records anchor on primary flagship branch ('branch_calicut') so default Dental UI views render exact 10 / 100
  const primaryBranchId = 'branch_calicut';
  const primaryBranchName = 'ABC Dental Flagship Calicut';

  // 2. Dental Branches (10 in medium, 100 in large)
  const branchCatalog = [
    {
      tenantId,
      branchId: 'branch_calicut',
      name: 'ABC Dental Flagship Calicut',
      code: 'CAL-01',
      type: 'Flagship' as const,
      address: 'Mavoor Road, Opposite Focus Mall',
      city: 'Calicut',
      state: 'Kerala',
      pincode: '673004',
      country: 'India',
      phone: '+91 98100 01099',
      branchManager: 'Dr. Manoj',
      chairsCount: targetCount,
      workingHours: 'Mon-Sat: 09:00 AM - 08:00 PM',
      weeklyHolidays: 'Sunday',
      isPrimary: true,
      isActive: true,
      legalEntityName: 'Tharo Dental & Implant Centres Pvt Ltd',
      gstin: '32AABCT4921D1Z8',
      pan: 'AABCT4921D',
      clinicRegNumber: 'KDC-REG-CL-4402',
      stateLicenceNumber: 'KL-MED-2026-109',
      taxState: 'Kerala',
      upiVpa: 'abcdental.calicut@hdfcbank',
      emergencyContact: '+91 98100 01100'
    },
    {
      tenantId,
      branchId: 'branch_kochi',
      name: 'ABC Dental Kochi Studio',
      code: 'KOC-02',
      type: 'Satellite' as const,
      address: 'Panampilly Nagar Main Avenue',
      city: 'Kochi',
      state: 'Kerala',
      pincode: '682036',
      country: 'India',
      phone: '+91 98100 02099',
      branchManager: 'Dr. Priya',
      chairsCount: 3,
      workingHours: 'Mon-Sat: 09:30 AM - 07:30 PM',
      weeklyHolidays: 'Sunday',
      legalEntityName: 'Tharo Dental & Implant Centres Pvt Ltd',
      gstin: '32AABCT4921D1Z8',
      pan: 'AABCT4921D',
      taxState: 'Kerala',
      upiVpa: 'abcdental.kochi@hdfcbank',
      isPrimary: false,
      isActive: true
    },
    {
      tenantId,
      branchId: 'branch_bangalore',
      name: 'ABC Implant & Aligner Hub Bangalore',
      code: 'BLR-03',
      type: 'Specialist' as const,
      address: '100 Feet Road, Indiranagar HAL 2nd Stage',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
      country: 'India',
      phone: '+91 98100 03099',
      branchManager: 'Dr. Anil Verma',
      chairsCount: 3,
      workingHours: 'Tue-Sun: 10:00 AM - 08:30 PM',
      weeklyHolidays: 'Monday',
      legalEntityName: 'Tharo Dental & Implant Centres Pvt Ltd',
      gstin: '29AABCT4921D1Z5',
      pan: 'AABCT4921D',
      clinicRegNumber: 'KPME-BLR-8821',
      stateLicenceNumber: 'KA-DEN-2026-412',
      taxState: 'Karnataka',
      upiVpa: 'abcdental.blr@hdfcbank',
      emergencyContact: '+91 98100 03100',
      isPrimary: false,
      isActive: true
    }
  ];
  const branchTypes = ['Satellite', 'Specialist', 'Express'] as const;
  const branchCities = [
    { city: 'Thrissur', state: 'Kerala', pin: '680001' },
    { city: 'Trivandrum', state: 'Kerala', pin: '695001' },
    { city: 'Mysuru', state: 'Karnataka', pin: '570001' },
    { city: 'Coimbatore', state: 'Tamil Nadu', pin: '641001' },
    { city: 'Chennai', state: 'Tamil Nadu', pin: '600001' }
  ];
  const branches: any[] = [...branchCatalog];
  while (branches.length < targetCount) {
    const i = branches.length;
    const loc = branchCities[i % branchCities.length];
    branches.push({
      tenantId,
      branchId: `branch_den_${i + 1}`,
      name: `ABC Dental ${loc.city} Clinic #${i + 1}`,
      code: `DEN-${String(i + 1).padStart(3, '0')}`,
      type: branchTypes[i % branchTypes.length],
      address: `MG Civic Avenue Block ${(i % 9) + 1}`,
      city: loc.city,
      state: loc.state,
      pincode: loc.pin,
      country: 'India',
      phone: `+91 98100 ${String(40000 + i)}`,
      branchManager: `Dr. Lead ${(i % 10) + 1}`,
      chairsCount: 2 + (i % 3),
      workingHours: 'Mon-Sat: 09:30 AM - 07:30 PM',
      weeklyHolidays: 'Sunday',
      isPrimary: false,
      isActive: true
    });
  }
  await DentalBranch.insertMany(branches.slice(0, targetCount));

  // 3. Dental Roles (10 in medium, 100 in large covering Organisation | Branch | Custom)
  const roleCatalog = [
    {
      tenantId,
      roleId: 'role_super_admin',
      name: 'Super Admin',
      description: 'Complete multi-branch clinic authority including audit governance.',
      roleScope: 'Organisation' as const,
      branchScope: 'All Branches',
      assignedCount: 1,
      permissions: {
        'Patients Management': { View: true, Create: true, Edit: true, Delete: true, Approve: true, Export: true, Manage: true },
        'Appointments & Queue': { View: true, Create: true, Edit: true, Manage: true },
        'Audit & System Logs': { View: true, Edit: true, Manage: true }
      },
      additionalPrivileges: ['View All Branches', 'Approve Refunds', 'View Audit & Logs', 'Edit Audit & Logs'],
      isSystemDefault: true,
      isActive: true
    },
    {
      tenantId,
      roleId: 'role_doctor',
      name: 'Senior Dentist',
      description: 'Clinical EMR, odontogram, prescriptions, and treatment plan approvals.',
      roleScope: 'Branch' as const,
      branchScope: 'All Branches',
      assignedCount: 4,
      permissions: {
        'Clinical Notes & EMR': { View: true, Create: true, Edit: true, Approve: true },
        'Prescriptions & Rx': { View: true, Create: true, Edit: true }
      },
      additionalPrivileges: ['Clinical Sign-Off'],
      isSystemDefault: true,
      isActive: true
    },
    {
      tenantId,
      roleId: 'role_receptionist',
      name: 'Receptionist',
      description: 'Front-desk queue check-ins, scheduling, and GST receipts.',
      roleScope: 'Branch' as const,
      branchScope: 'Assigned Branch',
      assignedCount: 3,
      permissions: {
        'Appointments & Queue': { View: true, Create: true, Edit: true },
        'Billing & Payments': { View: true, Create: true }
      },
      additionalPrivileges: [],
      isSystemDefault: true,
      isActive: true
    },
    {
      tenantId,
      roleId: 'role_branch_admin',
      name: 'Branch Admin',
      description: 'Single branch clinic operations manager.',
      roleScope: 'Branch' as const,
      branchScope: 'Assigned Branch',
      assignedCount: 2,
      permissions: {
        'Patients Management': { View: true, Create: true, Edit: true },
        'Appointments & Queue': { View: true, Create: true, Edit: true, Manage: true }
      },
      additionalPrivileges: ['Manage Branch Access', 'Approve Discounts'],
      isSystemDefault: true,
      isActive: true
    },
    {
      tenantId,
      roleId: 'role_sterilization_lead',
      name: 'Sterilization & Hygiene Coordinator',
      description: 'Custom clinical compliance role managing autoclave cycles and inventory.',
      roleScope: 'Custom' as const,
      branchScope: 'Assigned Branch',
      assignedCount: 2,
      permissions: {
        'Billing & Payments': { View: true },
        'Audit & System Logs': { View: true }
      },
      additionalPrivileges: ['Sterilization Sign-Off', 'Stock Transfer Approval'],
      isSystemDefault: false,
      isActive: true
    }
  ];
  const roleScopes = ['Organisation', 'Branch', 'Custom'] as const;
  const rolesToSeed: any[] = [...roleCatalog];
  while (rolesToSeed.length < targetCount) {
    const i = rolesToSeed.length;
    const src = roleCatalog[i % roleCatalog.length];
    rolesToSeed.push({
      ...src,
      tenantId,
      roleId: `role_den_${i + 1}`,
      name: `${src.name} Tier ${i + 1}`,
      roleScope: roleScopes[i % roleScopes.length],
      isSystemDefault: false
    });
  }
  await DentalRole.insertMany(rolesToSeed.slice(0, targetCount));

  // 4. Dental Staff (10 in medium, 100 in large on primary branch)
  const staffCatalog = [
    { tenantId, staffId: 'doc_manoj', name: 'Dr. Manoj', email: 'dr.manoj@tharodental.in', mobile: '+919810009001', employeeId: 'DEN-DOC-01', roleId: 'role_doctor', roleName: 'Senior Dentist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Chief Oral Surgeon & Endodontist', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'inclinic' as const },
    { tenantId, staffId: 'staff_deepa', name: 'Deepa V', email: 'deepa.v@tharodental.in', mobile: '+919810009002', employeeId: 'DEN-REC-02', roleId: 'role_receptionist', roleName: 'Receptionist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Front Desk Coordinator', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'online' as const },
    { tenantId, staffId: 'doc_priya', name: 'Dr. Priya', email: 'dr.priya@tharodental.in', mobile: '+919810009003', employeeId: 'DEN-DOC-03', roleId: 'role_doctor', roleName: 'Senior Dentist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Prosthodontist & Pediatric Lead', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'inclinic' as const },
    { tenantId, staffId: 'staff_anitha', name: 'Anitha R', email: 'anitha.r@tharodental.in', mobile: '+919810009004', employeeId: 'DEN-NRS-04', roleId: 'role_receptionist', roleName: 'Receptionist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Senior Dental Nurse & Sterilization Lead', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'inclinic' as const },
    { tenantId, staffId: 'doc_suresh', name: 'Dr. Suresh', email: 'dr.suresh@tharodental.in', mobile: '+919810009005', employeeId: 'DEN-DOC-05', roleId: 'role_doctor', roleName: 'Senior Dentist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Visiting Orthodontist & Aligner Specialist', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'online' as const },
    { tenantId, staffId: 'doc_anil', name: 'Dr. Anil Verma', email: 'dr.anil@tharodental.in', mobile: '+919810009006', employeeId: 'DEN-DOC-06', roleId: 'role_branch_admin', roleName: 'Branch Admin', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Implantologist & Branch Lead', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'inclinic' as const, additionalPrivileges: ['Manage Branch Access'] },
    { tenantId, staffId: 'STF-ACC-06', name: 'Karan Patel', email: 'karan.patel@tharodental.in', mobile: '+919810009007', employeeId: 'DEN-FIN-07', roleId: 'role_super_admin', roleName: 'Super Admin', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'TPA Insurance & Ledger Controller', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'away' as const, additionalPrivileges: ['Approve Refunds', 'Access Financial Reports'] },
    { tenantId, staffId: 'doc_nisha_invite', name: 'Dr. Nisha Kurian', email: 'nisha.kurian@tharodental.in', mobile: '+919810009008', employeeId: 'DEN-DOC-08', roleId: 'role_doctor', roleName: 'Senior Dentist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Periodontist (Consultant)', accountStatus: 'Pending Invitation' as const, invitationStatus: 'Pending' as const, accountAccess: false, dutyStatus: 'offline' as const },
    { tenantId, staffId: 'doc_rohit', name: 'Dr. Rohit Shenoy', email: 'dr.rohit@tharodental.in', mobile: '+919810009009', employeeId: 'DEN-DOC-09', roleId: 'role_doctor', roleName: 'Senior Dentist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Cosmetic & Laser Dentist', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'inclinic' as const },
    { tenantId, staffId: 'staff_kavya', name: 'Kavya Ramesh', email: 'kavya.r@tharodental.in', mobile: '+919810009010', employeeId: 'DEN-HYG-10', roleId: 'role_sterilization_lead', roleName: 'Sterilization & Hygiene Coordinator', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Dental Hygienist & CSSD Officer', accountStatus: 'Active' as const, invitationStatus: 'Accepted' as const, accountAccess: true, dutyStatus: 'online' as const },
    { tenantId, staffId: 'doc_megha', name: 'Dr. Megha Krishnan', email: 'megha.k@tharodental.in', mobile: '+919810009011', employeeId: 'DEN-DOC-11', roleId: 'role_doctor', roleName: 'Senior Dentist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Pedodontist (Sabbatical)', accountStatus: 'Suspended' as const, invitationStatus: 'Accepted' as const, accountAccess: false, dutyStatus: 'offline' as const },
    { tenantId, staffId: 'staff_arjun', name: 'Arjun Menon', email: 'arjun.m@tharodental.in', mobile: '+919810009012', employeeId: 'DEN-REC-12', roleId: 'role_receptionist', roleName: 'Receptionist', branchId: primaryBranchId, branchName: primaryBranchName, designation: 'Former Front Desk Executive', accountStatus: 'Deactivated' as const, invitationStatus: 'Accepted' as const, accountAccess: false, dutyStatus: 'offline' as const }
  ];
  const accountStatuses = ['Active', 'Active', 'Active', 'Pending Invitation', 'Suspended', 'Deactivated'] as const;
  const dutyStatuses = ['inclinic', 'online', 'away', 'offline'] as const;
  const staffToSeed: any[] = staffCatalog.slice(0, targetCount);
  while (staffToSeed.length < targetCount) {
    const i = staffToSeed.length;
    const isDoc = i % 2 === 0;
    const accSt = accountStatuses[i % accountStatuses.length];
    staffToSeed.push({
      tenantId,
      staffId: isDoc ? `doc_den_${i + 1}` : `stf_den_${i + 1}`,
      name: isDoc ? `Dr. Specialist ${i + 1}` : `Staff Member ${i + 1}`,
      email: `member${i + 1}@tharodental.in`,
      mobile: `+9198100${String(9001 + i).padStart(5, '0')}`,
      employeeId: `DEN-STF-${String(i + 1).padStart(3, '0')}`,
      roleId: isDoc ? 'role_doctor' : 'role_receptionist',
      roleName: isDoc ? 'Senior Dentist' : 'Receptionist',
      branchId: primaryBranchId,
      branchName: primaryBranchName,
      designation: isDoc ? 'Associate Dental Surgeon' : 'Clinical Assistant & Coordinator',
      accountStatus: accSt,
      invitationStatus: accSt === 'Pending Invitation' ? 'Pending' : 'Accepted',
      accountAccess: accSt === 'Active',
      dutyStatus: accSt === 'Active' ? dutyStatuses[i % 3] : 'offline'
    });
  }
  await DentalStaff.insertMany(staffToSeed.slice(0, targetCount));

  // 5. Dental Chairs on primary branch (10 in medium, 100 in large; unique { tenantId, branchId, chairId })
  const chairSpecs = [
    { name: 'Operatory 1 - Surgical & Endodontics', chairType: 'surgical' as const, status: 'active' as const, assignedDoctorId: 'doc_manoj', assignedDoctorName: 'Dr. Manoj' },
    { name: 'Operatory 2 - Restorative Suite', chairType: 'general' as const, status: 'active' as const, assignedDoctorId: 'doc_priya', assignedDoctorName: 'Dr. Priya' },
    { name: 'Operatory 3 - Pediatric & Hygiene', chairType: 'pediatric' as const, status: 'active' as const },
    { name: 'Operatory 4 - Isolation Chair', chairType: 'hygiene' as const, status: 'maintenance' as const, notes: 'Ultrasonic scaler handpiece tubing replacement' },
    { name: 'Operatory 5 - Aligner & Scan Suite', chairType: 'ortho' as const, status: 'active' as const, assignedDoctorId: 'doc_suresh', assignedDoctorName: 'Dr. Suresh' },
    { name: 'Operatory 6 - Implant OT Theatre', chairType: 'surgical' as const, status: 'active' as const, assignedDoctorId: 'doc_anil', assignedDoctorName: 'Dr. Anil Verma' },
    { name: 'Operatory 7 - Preventive Prophylaxis', chairType: 'hygiene' as const, status: 'inactive' as const }
  ];
  const chairsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const spec = chairSpecs[i % chairSpecs.length];
    chairsToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      chairId: `chair_${i + 1}`,
      name: i < chairSpecs.length ? spec.name : `Operatory ${i + 1} - ${spec.chairType.toUpperCase()} Bay`,
      operatoryNumber: i + 1,
      chairType: spec.chairType,
      status: spec.status,
      ...(spec.assignedDoctorId ? { assignedDoctorId: spec.assignedDoctorId, assignedDoctorName: spec.assignedDoctorName } : {}),
      ...(spec.notes ? { notes: spec.notes } : {})
    });
  }
  await DentalChair.insertMany(chairsToSeed);

  // 6. Dental Inventory Items (10 in medium, 100 in large across all 8 categories)
  const invBase = [
    { tenantId, branchId: primaryBranchId, name: 'Filtek Z350 XT Universal Composite (A2)', category: 'restorative' as const, sku: '3M-FLT-A2', currentStock: 14, minAlertThreshold: 4, unit: 'syringes', costPerUnit: 1450, supplierName: '3M Healthcare India', batchNumber: '3M-2026-08', expiryDate: new Date('2027-08-30'), location: 'Operatory 1 Cabinet A' },
    { tenantId, branchId: primaryBranchId, name: 'Disposable Nitrile Exam Gloves (Medium)', category: 'ppe_disposable' as const, sku: 'NITR-MED-100', currentStock: 18, minAlertThreshold: 5, unit: 'boxes', costPerUnit: 340, location: 'Sterilization Rack' },
    { tenantId, branchId: primaryBranchId, name: 'Lignocaine 2% with Adrenaline (Lignox 2%)', category: 'anesthetic' as const, sku: 'IND-LIG-30ML', currentStock: 3, minAlertThreshold: 6, unit: 'boxes', costPerUnit: 480, supplierName: 'Indoco Remedies Ltd', batchNumber: 'IND-9921', expiryDate: new Date('2027-03-15'), location: 'Operatory 1 Cold Box' },
    { tenantId, branchId: primaryBranchId, name: 'ProTaper Gold Rotary Files (SX-F3)', category: 'endodontic' as const, sku: 'DEN-PTG-25MM', currentStock: 8, minAlertThreshold: 3, unit: 'packs', costPerUnit: 2100, supplierName: 'Dentsply Sirona India', batchNumber: 'DS-4412', expiryDate: new Date('2028-05-20'), location: 'Endo Tray Cabinet' },
    { tenantId, branchId: primaryBranchId, name: 'Alginate Impression Powder (Cavex)', category: 'impression' as const, sku: 'CAV-ALG-500G', currentStock: 11, minAlertThreshold: 4, unit: 'bags', costPerUnit: 650, supplierName: 'Cavex Holland', batchNumber: 'CVX-1082', expiryDate: new Date('2027-04-10'), location: 'Lab Bay' },
    { tenantId, branchId: primaryBranchId, name: 'Bio-Ceramic Root Canal Sealer', category: 'endodontic' as const, sku: 'ANG-BCS-2G', currentStock: 1, minAlertThreshold: 3, unit: 'syringe', costPerUnit: 3200, supplierName: 'Angelus Dental', batchNumber: 'ANG-7744', expiryDate: new Date('2027-01-28'), location: 'Endo Suite 1' },
    { tenantId, branchId: primaryBranchId, name: 'Chlorhexidine Mouthwash 0.2% (Clinic Retail)', category: 'hygiene' as const, sku: 'CHX-200ML', currentStock: 25, minAlertThreshold: 6, unit: 'bottles', costPerUnit: 95, isSellable: true, sellingPrice: 180, supplierName: 'ICPA Health Products', batchNumber: 'ICPA-402', expiryDate: new Date('2028-02-01'), location: 'Reception Pharmacy Shelf' },
    { tenantId, branchId: primaryBranchId, name: 'Waterpik Cordless Pulse Flosser (Take-Home)', category: 'hygiene' as const, sku: 'WTP-PLS-01', currentStock: 5, minAlertThreshold: 2, unit: 'units', costPerUnit: 3100, isSellable: true, sellingPrice: 4490, supplierName: 'DentalKart Supplies', batchNumber: 'WTP-2026', expiryDate: new Date('2030-01-01'), location: 'Reception Showcase' },
    { tenantId, branchId: primaryBranchId, name: 'Osstem TSIII Titanium Implant Fixture (4.2x10mm)', category: 'surgical' as const, sku: 'OSST-TS3-4210', currentStock: 2, minAlertThreshold: 4, unit: 'fixtures', costPerUnit: 7800, supplierName: 'Osstem Dental Implants', batchNumber: 'OSS-9901', expiryDate: new Date('2029-01-01'), location: 'Surgical Vault' },
    { tenantId, branchId: primaryBranchId, name: 'Self-Ligating Ceramic Orthodontic Bracket Kit', category: 'orthodontic' as const, sku: 'ORM-CER-20', currentStock: 6, minAlertThreshold: 2, unit: 'kits', costPerUnit: 4900, supplierName: 'Ormco India', batchNumber: 'ORM-510', expiryDate: new Date('2029-06-01'), location: 'Ortho Drawer' }
  ];
  const invCategories = ['restorative', 'endodontic', 'surgical', 'hygiene', 'impression', 'orthodontic', 'anesthetic', 'ppe_disposable'] as const;
  const invList: any[] = [...invBase];
  while (invList.length < targetCount) {
    const i = invList.length;
    const cat = invCategories[i % invCategories.length];
    invList.push({
      tenantId,
      branchId: primaryBranchId,
      name: `${cat.replace('_', ' ').toUpperCase()} Clinical Kit #${i + 1}`,
      category: cat,
      sku: `DEN-SKU-${101 + i}`,
      currentStock: i % 5 === 0 ? 2 : 12 + (i % 14),
      minAlertThreshold: 4,
      unit: cat === 'ppe_disposable' ? 'boxes' : cat === 'hygiene' ? 'bottles' : 'packs',
      costPerUnit: 450 + (i % 8) * 350,
      isSellable: cat === 'hygiene',
      sellingPrice: cat === 'hygiene' ? 650 + (i % 4) * 150 : undefined,
      supplierName: i % 2 === 0 ? '3M Healthcare India' : 'DentalKart Supplies',
      batchNumber: `BATCH-2026-${100 + i}`,
      expiryDate: new Date(now.getTime() + (90 + i * 10) * 86400000),
      location: 'Central Store Room'
    });
  }
  const insertedInventory = await DentalInventoryItem.insertMany(invList.slice(0, targetCount));
  const compInvId = String(insertedInventory[0]?._id || '');
  const gloveInvId = String(insertedInventory[1]?._id || '');
  const endoFileInvId = String(insertedInventory[3]?._id || '');

  // 7. Dental Services (10 in medium, 100 in large)
  const serviceCatalog = [
    { tenantId, name: 'Comprehensive Oral Exam & RVG X-Ray', category: 'General & Consultation', code: 'D0150', durationMinutes: 20, price: 500, costPrice: 40, commissionRate: 15, isActive: true, isPopular: true },
    { tenantId, name: 'Ultrasonic Scaling & Air-Flow Polishing', category: 'Periodontics', code: 'D1110', durationMinutes: 30, price: 1500, costPrice: 120, commissionRate: 18, isActive: true, isPopular: true },
    { tenantId, name: 'Molar Rotary Root Canal Treatment (RCT)', category: 'Endodontics', code: 'D3330', durationMinutes: 60, price: 5500, costPrice: 950, commissionRate: 22, consumablesUsed: endoFileInvId ? [{ inventoryItemId: endoFileInvId, itemName: 'ProTaper Gold Rotary Files (SX-F3)', quantityPerProcedure: 1 }] : [], isActive: true, isPopular: true },
    { tenantId, name: 'Monolithic Zirconia Crown (15-Yr Warranty)', category: 'Prosthodontics', code: 'D2740', durationMinutes: 45, price: 8500, costPrice: 2200, commissionRate: 20, isActive: true, isPopular: true },
    { tenantId, name: 'Single Titanium Dental Implant & Crown', category: 'Implantology', code: 'D6010', durationMinutes: 90, price: 32000, costPrice: 9800, commissionRate: 25, isActive: true, isPopular: true },
    { tenantId, name: 'Complete Clear Aligners Treatment (Dual Arch)', category: 'Orthodontics', code: 'D8090', durationMinutes: 45, price: 55000, costPrice: 22000, commissionRate: 18, isActive: true, isPopular: true },
    { tenantId, name: 'Class II Posterior Composite Restoration', category: 'Restorative Dentistry', code: 'D2392', durationMinutes: 35, price: 1800, costPrice: 320, commissionRate: 18, consumablesUsed: compInvId ? [{ inventoryItemId: compInvId, itemName: 'Filtek Z350 XT Universal Composite (A2)', quantityPerProcedure: 0.25 }] : [], isActive: true },
    { tenantId, name: 'Impacted Third Molar Surgical Extraction', category: 'Oral Surgery', code: 'D7240', durationMinutes: 60, price: 6500, costPrice: 800, commissionRate: 22, consumablesUsed: gloveInvId ? [{ inventoryItemId: gloveInvId, itemName: 'Disposable Nitrile Exam Gloves (Medium)', quantityPerProcedure: 1 }] : [], isActive: true },
    { tenantId, name: 'In-Office Laser Teeth Whitening', category: 'Cosmetic Dentistry', code: 'D9972', durationMinutes: 60, price: 7500, costPrice: 1200, commissionRate: 20, isActive: true },
    { tenantId, name: 'Pediatric Fluoride Varnish & Sealant', category: 'Pediatric Dentistry', code: 'D1351', durationMinutes: 25, price: 1200, costPrice: 160, commissionRate: 15, isActive: true },
    { tenantId, name: 'Laser Gum Depigmentation & Gingivoplasty', category: 'Periodontics', code: 'D4210', durationMinutes: 45, price: 9000, costPrice: 1100, commissionRate: 20, isActive: true },
    { tenantId, name: 'PRF Bone Graft & Indirect Sinus Lift', category: 'Implantology', code: 'D7953', durationMinutes: 75, price: 14500, costPrice: 4200, commissionRate: 22, isActive: true },
    { tenantId, name: 'CAD-CAM E.max Ceramic Inlay / Onlay', category: 'Prosthodontics', code: 'D2642', durationMinutes: 50, price: 9500, costPrice: 2800, commissionRate: 18, isActive: true },
    { tenantId, name: 'Pulpectomy & Pediatric Stainless Steel Crown', category: 'Pediatric Dentistry', code: 'D3230', durationMinutes: 45, price: 4200, costPrice: 700, commissionRate: 18, isActive: true },
    { tenantId, name: 'Custom TMJ Night Guard & Occlusal Splint', category: 'Orthodontics', code: 'D9944', durationMinutes: 30, price: 4800, costPrice: 1200, commissionRate: 15, isActive: true },
    { tenantId, name: 'CBCT 3D Full-Arch Diagnostic Scan & Report', category: 'General & Consultation', code: 'D0367', durationMinutes: 20, price: 2500, costPrice: 300, commissionRate: 12, isActive: true }
  ];
  const servicesToSeed: any[] = serviceCatalog.slice(0, targetCount);
  while (servicesToSeed.length < targetCount) {
    const i = servicesToSeed.length;
    const base = serviceCatalog[i % serviceCatalog.length];
    servicesToSeed.push({
      tenantId,
      name: `${base.name} — Protocol #${i + 1}`,
      category: base.category,
      code: `D${String(5100 + i)}`,
      durationMinutes: base.durationMinutes,
      price: base.price + (i % 4) * 500,
      costPrice: base.costPrice,
      commissionRate: base.commissionRate,
      isActive: true,
      isPopular: i % 5 === 0
    });
  }
  await DentalService.insertMany(servicesToSeed.slice(0, targetCount));

  // 8. Dental Appointments (10 in medium, 100 in large on primary branch)
  const ajithId = findCustId('+919810001001', 0);
  const priyaId = findCustId('+919810001002', 1);
  const irfanId = findCustId('+919810001003', 2);
  const meeraId = findCustId('+919810001004', 3);
  const rameshId = findCustId('+919810001005', 4);
  const lakshmiId = findCustId('+919810001006', 5);
  const vikramId = findCustId('+919810001007', 6);
  const aaravId = findCustId('+919810001008', 7);

  const baseAppts = [
    { tenantId, branchId: primaryBranchId, customerId: ajithId, patientName: 'Ajith Kumar P', patientPhone: '+919810001001', patientAge: 35, patientGender: 'male' as const, doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', chairId: 'chair_1', scheduledTime: slotDate(0, 10, 0), durationMinutes: 45, reasonForVisit: 'Molar Rotary Root Canal Treatment (RCT)', toothNumbers: [36], status: 'confirmed' as const, preferredSlot: 'morning' as const, source: 'whatsapp' as const, whatsappReminderSent: true },
    { tenantId, branchId: primaryBranchId, customerId: priyaId, patientName: 'Priya Menon', patientPhone: '+919810001002', patientAge: 31, patientGender: 'female' as const, doctorId: 'doc_priya', doctorName: 'Dr. Priya', chairId: 'chair_2', scheduledTime: slotDate(0, 11, 0), durationMinutes: 45, reasonForVisit: 'Zirconia Crown Trial & Shade Match', toothNumbers: [21], status: 'checked_in' as const, preferredSlot: 'morning' as const, source: 'whatsapp' as const, checkInTime: new Date(now.getTime() - 10 * 60 * 1000), whatsappReminderSent: true },
    { tenantId, branchId: primaryBranchId, customerId: irfanId, patientName: 'Mohammed Irfan', patientPhone: '+919810001003', patientAge: 28, patientGender: 'male' as const, doctorId: 'doc_suresh', doctorName: 'Dr. Suresh', chairId: 'chair_5', scheduledTime: slotDate(0, 12, 30), durationMinutes: 45, reasonForVisit: 'Clear Aligner 3D Intraoral Scan', toothNumbers: [11, 12, 21, 22], status: 'in_process' as const, preferredSlot: 'afternoon' as const, source: 'website' as const, checkInTime: new Date(now.getTime() - 25 * 60 * 1000), chairStartTime: new Date(now.getTime() - 15 * 60 * 1000), whatsappReminderSent: true },
    { tenantId, branchId: primaryBranchId, customerId: meeraId, patientName: 'Meera Nair', patientPhone: '+919810001004', patientAge: 46, patientGender: 'female' as const, doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', chairId: 'chair_1', scheduledTime: slotDate(-1, 10, 30), durationMinutes: 90, reasonForVisit: 'Stage 1 Titanium Implant Placement', toothNumbers: [46], status: 'completed' as const, preferredSlot: 'morning' as const, source: 'phone' as const, consumablesDeducted: true, whatsappReminderSent: true },
    { tenantId, branchId: primaryBranchId, customerId: lakshmiId, patientName: 'Lakshmi Devi', patientPhone: '+919810001006', patientAge: 58, patientGender: 'female' as const, doctorId: 'doc_priya', doctorName: 'Dr. Priya', chairId: 'chair_3', scheduledTime: slotDate(2, 16, 0), durationMinutes: 30, reasonForVisit: '6-Month Hygiene Recall Scaling', status: 'booked' as const, preferredSlot: 'evening' as const, source: 'whatsapp' as const, whatsappReminderSent: false },
    { tenantId, branchId: primaryBranchId, customerId: aaravId, patientName: 'Baby Aarav Menon', patientPhone: '+919810001008', patientAge: 7, patientGender: 'male' as const, doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', chairId: 'chair_3', scheduledTime: slotDate(0, 15, 0), durationMinutes: 30, reasonForVisit: 'Pediatric Fluoride Varnish & Sealant', toothNumbers: [74, 84], status: 'requested' as const, preferredSlot: 'afternoon' as const, slotAssigned: false, source: 'whatsapp' as const, whatsappReminderSent: false },
    { tenantId, branchId: primaryBranchId, customerId: rameshId, patientName: 'Ramesh Gupta', patientPhone: '+919810001005', patientAge: 34, patientGender: 'male' as const, doctorId: 'doc_anil', doctorName: 'Dr. Anil Verma', chairId: 'chair_6', scheduledTime: slotDate(-2, 14, 0), durationMinutes: 60, reasonForVisit: 'In-Office Laser Teeth Whitening', status: 'completed' as const, preferredSlot: 'afternoon' as const, source: 'walkin' as const, consumablesDeducted: true, whatsappReminderSent: true },
    { tenantId, branchId: primaryBranchId, customerId: vikramId, patientName: 'Vikramjit Singh', patientPhone: '+919810001007', patientAge: 29, patientGender: 'male' as const, doctorId: 'doc_anil', doctorName: 'Dr. Anil Verma', chairId: 'chair_6', scheduledTime: slotDate(-3, 17, 0), durationMinutes: 60, reasonForVisit: 'Impacted Third Molar Surgical Extraction', toothNumbers: [48], status: 'completed' as const, preferredSlot: 'evening' as const, source: 'external' as const, consumablesDeducted: true, whatsappReminderSent: true },
    { tenantId, branchId: primaryBranchId, customerId: priyaId, patientName: 'Priya Menon', patientPhone: '+919810001002', patientAge: 31, patientGender: 'female' as const, doctorId: 'doc_suresh', doctorName: 'Dr. Suresh', chairId: 'chair_5', scheduledTime: slotDate(1, 17, 30), durationMinutes: 45, reasonForVisit: 'Digital Smile Design Veneer Consult', toothNumbers: [11, 12, 21, 22], status: 'cancelled' as const, preferredSlot: 'evening' as const, source: 'whatsapp' as const, whatsappReminderSent: true, notes: 'Requested reschedule to Monday evening due to travel' },
    { tenantId, branchId: primaryBranchId, customerId: ajithId, patientName: 'Ajith Kumar P', patientPhone: '+919810001001', patientAge: 35, patientGender: 'male' as const, doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', chairId: 'chair_2', scheduledTime: slotDate(-4, 9, 30), durationMinutes: 30, reasonForVisit: 'Follow-up Occlusion Check', toothNumbers: [36], status: 'no_show' as const, preferredSlot: 'morning' as const, source: 'phone' as const, whatsappReminderSent: true }
  ];

  const apptStatuses = ['requested', 'pending', 'confirmed', 'booked', 'checked_in', 'in_process', 'completed', 'cancelled', 'no_show'] as const;
  const preferredSlots = ['morning', 'afternoon', 'evening'] as const;
  const genders = ['male', 'female', 'other'] as const;
  const apptSources = ['whatsapp', 'website', 'phone', 'walkin', 'external'] as const;
  const apptsToSeed: any[] = [...baseAppts];
  const activeDoctors = staffToSeed.filter((s) => s.staffId.startsWith('doc_') && s.accountStatus === 'Active');

  while (apptsToSeed.length < targetCount) {
    const i = apptsToSeed.length;
    const cust = findCust(i);
    const doc = activeDoctors[i % activeDoctors.length] || staffToSeed[0];
    const svc = servicesToSeed[i % servicesToSeed.length];
    const st = apptStatuses[i % apptStatuses.length];
    const dayOff = (i % 21) - 10;
    const hr = 9 + (i % 10);
    apptsToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      customerId: cust.id,
      patientName: cust.name,
      patientPhone: cust.phone,
      patientAge: 18 + (i % 52),
      patientGender: genders[i % genders.length],
      doctorId: doc.staffId,
      doctorName: doc.name,
      chairId: `chair_${(i % 6) + 1}`,
      scheduledTime: slotDate(dayOff, hr, (i % 2) * 30),
      durationMinutes: svc.durationMinutes,
      reasonForVisit: svc.name,
      toothNumbers: [11 + (i % 37)],
      status: st,
      preferredSlot: preferredSlots[i % preferredSlots.length],
      source: apptSources[i % apptSources.length],
      consumablesDeducted: st === 'completed',
      whatsappReminderSent: i % 3 !== 0
    });
  }
  const insertedAppts = await DentalAppointment.insertMany(apptsToSeed.slice(0, targetCount));

  // 9. Dental Invoices (10 in medium, 100 in large on primary branch)
  const invoiceBase = [
    { tenantId, branchId: primaryBranchId, invoiceNumber: 'INV-DEN-2026-101', customerId: ajithId, patientName: 'Ajith Kumar P', patientPhone: '+919810001001', doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', date: slotDate(0, 10, 45), lineItems: [{ procedureCode: 'D0150', description: 'Comprehensive Oral Exam & RVG X-Ray', unitPrice: 500, discount: 0, labCost: 0, netAmount: 500 }], totalAmount: 500, discountTotal: 0, grandTotal: 500, payments: [{ amount: 500, mode: 'upi' as const, transactionRef: 'UPI-448210', paidAt: now }], paidAmount: 500, pendingDue: 0, status: 'paid' as const, appointmentId: String(insertedAppts[0]?._id || '') },
    { tenantId, branchId: primaryBranchId, invoiceNumber: 'INV-DEN-2026-102', customerId: priyaId, patientName: 'Priya Menon', patientPhone: '+919810001002', doctorId: 'doc_priya', doctorName: 'Dr. Priya', date: slotDate(-1, 14, 0), lineItems: [{ procedureCode: 'D2740', description: 'Monolithic Zirconia Crown', toothNumbers: [21], unitPrice: 8500, discount: 500, labCost: 2200, netAmount: 8000 }], totalAmount: 8500, discountTotal: 500, grandTotal: 8000, payments: [{ amount: 4000, mode: 'card' as const, transactionRef: 'CARD-8821', paidAt: slotDate(-1, 14, 15) }], paidAmount: 4000, pendingDue: 4000, status: 'partial' as const, notes: 'Balance due at final crown cementation' },
    { tenantId, branchId: primaryBranchId, invoiceNumber: 'INV-DEN-2026-103', customerId: irfanId, patientName: 'Mohammed Irfan', patientPhone: '+919810001003', doctorId: 'doc_suresh', doctorName: 'Dr. Suresh', date: slotDate(-2, 12, 0), lineItems: [{ procedureCode: 'D8090', description: 'Complete Clear Aligners Treatment (Dual Arch)', toothNumbers: [11, 21], unitPrice: 55000, discount: 2000, labCost: 22000, netAmount: 53000 }], totalAmount: 55000, discountTotal: 2000, grandTotal: 53000, payments: [{ amount: 23000, mode: 'emi' as const, transactionRef: 'BAJAJ-EMI-109', paidAt: slotDate(-2, 12, 30) }], paidAmount: 23000, pendingDue: 30000, status: 'partial' as const, installments: [{ title: 'Down Payment (3D Scan)', amount: 23000, dueDate: slotDate(-2, 12, 0), status: 'paid' as const, paidAt: slotDate(-2, 12, 30) }, { title: 'Tray Dispatch Tranche 2', amount: 15000, dueDate: slotDate(-1, 12, 0), status: 'overdue' as const }, { title: 'Mid-Course Refinement Tranche', amount: 15000, dueDate: slotDate(25, 12, 0), status: 'pending' as const }] },
    { tenantId, branchId: primaryBranchId, invoiceNumber: 'INV-DEN-2026-104', customerId: meeraId, patientName: 'Meera Nair', patientPhone: '+919810001004', doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', date: slotDate(-1, 12, 15), lineItems: [{ procedureCode: 'D6010', description: 'Titanium Dental Implant + Crown', toothNumbers: [46], unitPrice: 32000, discount: 0, labCost: 9800, netAmount: 32000 }], totalAmount: 32000, discountTotal: 0, grandTotal: 32000, payments: [{ amount: 6000, mode: 'cash' as const, transactionRef: 'CSH-401', paidAt: slotDate(-1, 12, 15) }, { amount: 26000, mode: 'insurance' as const, transactionRef: 'STAR-TPA-902', paidAt: slotDate(0, 9, 0) }], paidAmount: 32000, pendingDue: 0, status: 'paid' as const, insuranceClaim: { tpaName: 'Star Health TPA', policyNumber: 'SH-KL-882104', claimAmount: 26000, patientCoPay: 6000, status: 'settled' as const, claimReferenceNumber: 'CLM-2026-STAR-901' } },
    { tenantId, branchId: primaryBranchId, invoiceNumber: 'INV-DEN-2026-105', customerId: vikramId, patientName: 'Vikramjit Singh', patientPhone: '+919810001007', doctorId: 'doc_anil', doctorName: 'Dr. Anil Verma', date: slotDate(-3, 18, 10), lineItems: [{ procedureCode: 'D7240', description: 'Impacted Third Molar Surgical Extraction', toothNumbers: [48], unitPrice: 6500, discount: 0, labCost: 0, netAmount: 6500 }], totalAmount: 6500, discountTotal: 0, grandTotal: 6500, payments: [], paidAmount: 0, pendingDue: 6500, status: 'pending' as const, notes: 'Corporate reimbursement claim pending submission' },
    { tenantId, branchId: primaryBranchId, invoiceNumber: 'INV-DEN-2026-106', customerId: rameshId, patientName: 'Ramesh Gupta', patientPhone: '+919810001005', doctorId: 'doc_anil', doctorName: 'Dr. Anil Verma', date: slotDate(-2, 15, 10), lineItems: [{ procedureCode: 'D9972', description: 'In-Office Laser Teeth Whitening', unitPrice: 7500, discount: 500, labCost: 0, netAmount: 7000 }], totalAmount: 7500, discountTotal: 500, grandTotal: 7000, payments: [{ amount: 7000, mode: 'cash' as const, paidAt: slotDate(-2, 15, 20) }], paidAmount: 7000, pendingDue: 0, status: 'paid' as const }
  ];

  const invoicePayModes = ['upi', 'cash', 'card', 'insurance', 'emi'] as const;
  const invoicesToSeed: any[] = [...invoiceBase];
  while (invoicesToSeed.length < targetCount) {
    const i = invoicesToSeed.length;
    const cust = findCust(i);
    const svc = servicesToSeed[i % servicesToSeed.length];
    const doc = activeDoctors[i % activeDoctors.length] || staffToSeed[0];
    const mode = invoicePayModes[i % invoicePayModes.length];
    const statusChoice = i % 5 === 0 ? ('pending' as const) : i % 4 === 0 ? ('partial' as const) : ('paid' as const);
    const discount = i % 3 === 0 ? 300 : 0;
    const grand = Math.max(500, svc.price - discount);
    const paid = statusChoice === 'paid' ? grand : statusChoice === 'partial' ? Math.round(grand / 2) : 0;
    invoicesToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      invoiceNumber: `INV-DEN-2026-${101 + i}`,
      customerId: cust.id,
      patientName: cust.name,
      patientPhone: cust.phone,
      doctorId: doc.staffId,
      doctorName: doc.name,
      date: slotDate(-(i % 18), 10 + (i % 8), 15),
      lineItems: [{ procedureCode: svc.code, description: svc.name, unitPrice: svc.price, discount, labCost: svc.costPrice, netAmount: grand }],
      totalAmount: svc.price,
      discountTotal: discount,
      grandTotal: grand,
      payments: paid > 0 ? [{ amount: paid, mode, transactionRef: `${mode.toUpperCase()}-DEN-${4000 + i}`, paidAt: slotDate(-(i % 18), 11, 0) }] : [],
      paidAmount: paid,
      pendingDue: grand - paid,
      status: statusChoice
    });
  }
  const insertedInvoices = await DentalInvoice.insertMany(invoicesToSeed.slice(0, targetCount));

  // 10. Odontogram Tooth Records (10 in medium, 100 in large; unique { tenantId, customerId, toothNumber })
  const toothBase = [
    { tenantId, customerId: ajithId, toothNumber: 36, surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'caries', buccal: 'sound', lingual: 'sound' }, condition: 'caries' as const, updatedByDoctorId: 'doc_manoj', notes: 'Deep occlusal caries reaching pulp horn; evaluate for RCT' },
    { tenantId, customerId: priyaId, toothNumber: 21, surfaces: { mesial: 'restoration_composite', distal: 'sound', occlusal: 'sound', buccal: 'restoration_composite', lingual: 'sound' }, condition: 'crown' as const, updatedByDoctorId: 'doc_priya' },
    { tenantId, customerId: meeraId, toothNumber: 46, surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' }, condition: 'implant' as const, updatedByDoctorId: 'doc_manoj', notes: 'Osstem TSIII fixture placed cleanly' },
    { tenantId, customerId: ajithId, toothNumber: 16, surfaces: { mesial: 'sound', distal: 'restoration_amalgam', occlusal: 'restoration_amalgam', buccal: 'sound', lingual: 'sound' }, condition: 'rct_done' as const, updatedByDoctorId: 'doc_manoj' },
    { tenantId, customerId: irfanId, toothNumber: 11, surfaces: { mesial: 'fracture', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' }, condition: 'rct_active' as const, updatedByDoctorId: 'doc_suresh' },
    { tenantId, customerId: lakshmiId, toothNumber: 35, surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' }, condition: 'bridge_abutment' as const, updatedByDoctorId: 'doc_priya' },
    { tenantId, customerId: lakshmiId, toothNumber: 36, surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' }, condition: 'missing' as const, updatedByDoctorId: 'doc_priya' },
    { tenantId, customerId: vikramId, toothNumber: 48, surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'caries', buccal: 'sound', lingual: 'sound' }, condition: 'impacted' as const, updatedByDoctorId: 'doc_anil' },
    { tenantId, customerId: aaravId, toothNumber: 74, surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' }, condition: 'healthy' as const, updatedByDoctorId: 'doc_priya', notes: 'Pediatric preventive sealant intact' }
  ];

  const fdiPool = [11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 74, 84];
  const conditions = ['healthy', 'caries', 'rct_active', 'rct_done', 'crown', 'bridge_abutment', 'implant', 'missing', 'impacted'] as const;
  const surfStates = ['sound', 'caries', 'restoration_composite', 'restoration_amalgam', 'fracture'] as const;
  const teethToSeed: any[] = [];
  const seenToothKeys = new Set<string>();

  for (const t of toothBase) {
    if (teethToSeed.length >= targetCount) break;
    const key = `${t.customerId}:${t.toothNumber}`;
    if (!seenToothKeys.has(key)) {
      seenToothKeys.add(key);
      teethToSeed.push(t);
    }
  }
  const custCount = Math.max(1, dentalCustomers.length);
  for (let tIdx = 0; tIdx < fdiPool.length && teethToSeed.length < targetCount; tIdx++) {
    for (let cIdx = 0; cIdx < custCount && teethToSeed.length < targetCount; cIdx++) {
      const cust = findCust(cIdx);
      const toothNumber = fdiPool[tIdx];
      const key = `${cust.id}:${toothNumber}`;
      if (seenToothKeys.has(key)) continue;
      seenToothKeys.add(key);
      const idx = teethToSeed.length;
      const surf = surfStates[idx % surfStates.length];
      teethToSeed.push({
        tenantId,
        customerId: cust.id,
        toothNumber,
        surfaces: { mesial: 'sound', distal: surf, occlusal: surf, buccal: 'sound', lingual: 'sound' },
        condition: conditions[idx % conditions.length],
        updatedByDoctorId: activeDoctors[idx % activeDoctors.length]?.staffId || 'doc_manoj',
        notes: `Charted FDI #${toothNumber} assessment`
      });
    }
  }
  await DentalToothRecord.insertMany(teethToSeed);

  // 11. Lab Vendors (10 in medium, 100 in large across all 4 categories)
  const vendorCatalog = [
    { tenantId, name: 'DentCare Dental Lab Pvt Ltd', category: 'dental_lab' as const, contactPerson: 'K. S. Narayanan', phone: '+919447122849', city: 'Kochi', turnaroundDays: 3, specialties: ['Zirconia Crowns', 'E.max Veneers'], outstandingPayables: 14200, rating: 4.9 },
    { tenantId, name: 'Illusion Aligners & CAD-CAM', category: 'dental_lab' as const, contactPerson: 'Sameer Merchant', phone: '+919167099482', city: 'Mumbai', turnaroundDays: 7, specialties: ['Clear Aligners', 'Night Guards'], outstandingPayables: 24500, rating: 4.8 },
    { tenantId, name: 'DentalKart Supplies', category: 'dental_materials' as const, contactPerson: 'Operations Desk', phone: '+911140844084', city: 'New Delhi', turnaroundDays: 2, specialties: ['Composites', 'Rotary Files', 'PPE'], outstandingPayables: 5400, rating: 4.7 },
    { tenantId, name: 'Indoco Pharma Dental Depot', category: 'pharma' as const, contactPerson: 'Raghav Menon', phone: '+912240108900', city: 'Mumbai', turnaroundDays: 2, specialties: ['Local Anesthetics', 'Post-Op Analgesics'], outstandingPayables: 3200, rating: 4.6 },
    { tenantId, name: 'W&H BioClave Equipment Services', category: 'equipment' as const, contactPerson: 'Vijayan P', phone: '+918040992100', city: 'Bengaluru', turnaroundDays: 5, specialties: ['Class-B Autoclaves', 'RVG Sensors'], outstandingPayables: 6500, rating: 4.9 },
    { tenantId, name: 'Vasa Denticity Prosthetics Lab', category: 'dental_lab' as const, contactPerson: 'Suresh Shetty', phone: '+918041223344', city: 'Bengaluru', turnaroundDays: 4, specialties: ['Titanium Abutments', 'Cast Partial Dentures'], outstandingPayables: 9800, rating: 4.7 },
    { tenantId, name: '3M Unitek Orthodontics Supply', category: 'dental_materials' as const, contactPerson: 'Ashwin Nair', phone: '+914842310011', city: 'Kochi', turnaroundDays: 3, specialties: ['Ceramic Brackets', 'NiTi Archwires'], outstandingPayables: 4200, rating: 4.8 },
    { tenantId, name: 'Dentsply Imaging & Chair AMC', category: 'equipment' as const, contactPerson: 'Harish Rao', phone: '+914952760088', city: 'Calicut', turnaroundDays: 3, specialties: ['CBCT Tubes', 'Chair Hydraulics'], outstandingPayables: 0, rating: 4.9 }
  ];
  const vendorCats = ['dental_lab', 'dental_materials', 'pharma', 'equipment'] as const;
  const vendorCities = ['Calicut', 'Kochi', 'Bengaluru'];
  const vendorsToSeed: any[] = [...vendorCatalog];
  while (vendorsToSeed.length < targetCount) {
    const i = vendorsToSeed.length;
    const cat = vendorCats[i % vendorCats.length];
    vendorsToSeed.push({
      tenantId,
      name: `Partner ${cat.replace('_', ' ')} Hub #${i + 1}`,
      category: cat,
      contactPerson: `Coordinator ${i + 1}`,
      phone: `+919447${String(100000 + i)}`,
      city: vendorCities[i % vendorCities.length],
      turnaroundDays: 2 + (i % 5),
      specialties: ['Prosthetics', 'Surgical Consumables'],
      outstandingPayables: (i % 4) * 3500,
      rating: 4.6
    });
  }
  await DentalLabVendor.insertMany(vendorsToSeed.slice(0, targetCount));

  // 12. Dental Attendance (10 in medium, 100 in large; 1 per seeded staff member on todayStr -> unique { tenantId, staffId, date })
  const attStatuses = ['present', 'present', 'late', 'half_day', 'on_leave', 'absent'] as const;
  const attToSeed = staffToSeed.slice(0, targetCount).map((st, idx) => ({
    tenantId,
    branchId: primaryBranchId,
    staffId: st.staffId,
    staffName: st.name,
    role: st.designation,
    date: todayStr,
    checkInTime: idx % 6 < 4 ? `0${8 + (idx % 2)}:${45 - (idx % 3) * 10}` : undefined,
    checkOutTime: idx % 6 === 3 ? '13:15' : idx % 6 < 2 ? '18:00' : undefined,
    totalHours: idx % 6 === 3 ? 4.4 : idx % 6 >= 4 ? 0 : 8.5,
    status: attStatuses[idx % attStatuses.length],
    notes: idx % 6 === 4 ? 'Approved conference travel' : idx % 6 === 2 ? 'Traffic delay 20m' : undefined
  }));
  await DentalAttendance.insertMany(attToSeed);

  // 13. Treatment Plans (10 in medium, 100 in large)
  const planBase = [
    { tenantId, branchId: primaryBranchId, customerId: ajithId, patientName: 'Ajith Kumar P', patientPhone: '+919810001001', doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', status: 'approved' as const, totalEstimate: 14000, items: [{ toothNumber: 36, surfaces: ['occlusal'], procedureCode: 'D3330', description: 'Rotary RCT (Tooth 36)', unitPrice: 5500, discount: 0, phaseStatus: 'approved' as const }, { toothNumber: 36, procedureCode: 'D2740', description: 'Zirconia Full Coverage Crown', unitPrice: 8500, discount: 0, phaseStatus: 'proposed' as const }] },
    { tenantId, branchId: primaryBranchId, customerId: irfanId, patientName: 'Mohammed Irfan', patientPhone: '+919810001003', doctorId: 'doc_suresh', doctorName: 'Dr. Suresh', status: 'in_progress' as const, totalEstimate: 53000, items: [{ toothNumber: 11, procedureCode: 'D8090', description: 'Dual-Arch Aligner Series (18 Trays)', unitPrice: 55000, discount: 2000, phaseStatus: 'in_progress' as const }] },
    { tenantId, branchId: primaryBranchId, customerId: meeraId, patientName: 'Meera Nair', patientPhone: '+919810001004', doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', status: 'completed' as const, totalEstimate: 32000, items: [{ toothNumber: 46, procedureCode: 'D6010', description: 'Single Titanium Implant + Abutment', unitPrice: 32000, discount: 0, phaseStatus: 'completed' as const }] },
    { tenantId, branchId: primaryBranchId, customerId: rameshId, patientName: 'Ramesh Gupta', patientPhone: '+919810001005', doctorId: 'doc_anil', doctorName: 'Dr. Anil Verma', status: 'proposed' as const, totalEstimate: 9500, items: [{ toothNumber: 24, procedureCode: 'D2642', description: 'CAD-CAM E.max Ceramic Onlay', unitPrice: 9500, discount: 0, phaseStatus: 'proposed' as const }] }
  ];
  const planStatuses = ['proposed', 'approved', 'in_progress', 'completed'] as const;
  const plansToSeed: any[] = [...planBase];
  while (plansToSeed.length < targetCount) {
    const i = plansToSeed.length;
    const cust = findCust(i);
    const svc = servicesToSeed[i % servicesToSeed.length];
    const st = planStatuses[i % planStatuses.length];
    const doc = activeDoctors[i % activeDoctors.length] || staffToSeed[0];
    plansToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      customerId: cust.id,
      patientName: cust.name,
      patientPhone: cust.phone,
      doctorId: doc.staffId,
      doctorName: doc.name,
      status: st,
      totalEstimate: svc.price,
      items: [{ toothNumber: fdiPool[i % 32], procedureCode: svc.code, description: svc.name, unitPrice: svc.price, discount: 0, phaseStatus: st }]
    });
  }
  await DentalTreatmentPlan.insertMany(plansToSeed.slice(0, targetCount));

  // 14. Prescriptions (10 in medium, 100 in large)
  const rxBase = [
    { tenantId, branchId: primaryBranchId, customerId: ajithId, patientName: 'Ajith Kumar P', patientPhone: '+919810001001', patientAge: 35, patientGender: 'male' as const, doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', doctorRegNo: 'KDC-14892', diagnosis: 'Acute Apical Periodontitis (Tooth 36)', allergiesNoted: ['Penicillin'], items: [{ medicineName: 'Clindamycin 300mg', genericComposition: 'Clindamycin HCl', dosage: '1-0-1 (After Meals)', duration: '5 Days', instructions: 'Penicillin-safe antibiotic' }, { medicineName: 'Aceclofenac + Paracetamol', genericComposition: '100mg + 325mg', dosage: '1-0-1 SOS', duration: '3 Days' }] },
    { tenantId, branchId: primaryBranchId, customerId: vikramId, patientName: 'Vikramjit Singh', patientPhone: '+919810001007', patientAge: 29, patientGender: 'male' as const, doctorId: 'doc_anil', doctorName: 'Dr. Anil Verma', doctorRegNo: 'KSDC-9844', diagnosis: 'Post-Op Impacted Third Molar (Tooth 48)', allergiesNoted: [], items: [{ medicineName: 'Augmentin 625 Duo', genericComposition: 'Amoxicillin + Clavulanic Acid', dosage: '1-0-1', duration: '5 Days' }, { medicineName: 'Chymoral Forte', dosage: '1-1-1 (Before Food)', duration: '4 Days', instructions: 'Anti-edema support' }] },
    { tenantId, branchId: primaryBranchId, customerId: meeraId, patientName: 'Meera Nair', patientPhone: '+919810001004', patientAge: 46, patientGender: 'female' as const, doctorId: 'doc_manoj', doctorName: 'Dr. Manoj', doctorRegNo: 'KDC-14892', diagnosis: 'Implant Fixture Stage-1 Prophylaxis (Tooth 46)', allergiesNoted: ['Sulfa drugs'], items: [{ medicineName: 'Cefixime 200mg', dosage: '1-0-1', duration: '5 Days' }, { medicineName: 'Hexidine 0.2% Mouthwash', dosage: '10ml Swish BD', duration: '14 Days' }] },
    { tenantId, branchId: primaryBranchId, customerId: priyaId, patientName: 'Priya Menon', patientPhone: '+919810001002', patientAge: 31, patientGender: 'female' as const, doctorId: 'doc_priya', doctorName: 'Dr. Priya', doctorRegNo: 'KDC-16304', diagnosis: 'Gingival Sulcus Sensitivity Post Crown Prep (Tooth 21)', allergiesNoted: [], items: [{ medicineName: 'Thermoseal Repair Toothpaste', dosage: 'Apply BD', duration: '14 Days' }, { medicineName: 'Zerodol-P', dosage: '1-0-1 SOS', duration: '3 Days' }] }
  ];
  const rxToSeed: any[] = [...rxBase];
  while (rxToSeed.length < targetCount) {
    const i = rxToSeed.length;
    const cust = findCust(i);
    const doc = activeDoctors[i % activeDoctors.length] || staffToSeed[0];
    rxToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      customerId: cust.id,
      patientName: cust.name,
      patientPhone: cust.phone,
      patientAge: 24 + (i % 40),
      patientGender: genders[i % genders.length],
      doctorId: doc.staffId,
      doctorName: doc.name,
      doctorRegNo: `KDC-${14890 + i}`,
      diagnosis: `Post-Procedure Prophylaxis & Analgesia Case #${i + 1}`,
      allergiesNoted: i % 4 === 0 ? ['NSAID sensitivity'] : [],
      items: [
        { medicineName: 'Amoxicillin 500mg', genericComposition: 'Amoxicillin Trihydrate', dosage: '1-1-1', duration: '5 Days' },
        { medicineName: 'Ketorol-DT 10mg', genericComposition: 'Ketorolac Tromethamine', dosage: '1 SOS', duration: '3 Days' }
      ]
    });
  }
  await DentalPrescription.insertMany(rxToSeed.slice(0, targetCount));

  // 15. Lab Orders (10 in medium, 100 in large covering all 4 statuses)
  const labStatuses = ['sent_to_lab', 'in_fabrication', 'received_at_clinic', 'cemented_fitted'] as const;
  const labOrdersToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const cust = findCust(i);
    const st = labStatuses[i % labStatuses.length];
    labOrdersToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      customerId: cust.id,
      patientName: cust.name,
      patientPhone: cust.phone,
      toothNumbers: [fdiPool[i % 24]],
      itemType: i % 3 === 0 ? 'Zirconia Crown' : i % 3 === 1 ? 'Clear Aligner Set' : 'E.max Ceramic Veneer',
      shade: i % 2 === 0 ? 'A2' : 'A1',
      labName: vendorsToSeed[i % 2].name,
      cost: 2200 + (i % 4) * 1400,
      sentDate: slotDate(-(2 + (i % 8)), 10, 0),
      expectedDate: slotDate(3 - (i % 5), 18, 0),
      receivedAt: st === 'received_at_clinic' || st === 'cemented_fitted' ? slotDate(-1, 16, 0) : undefined,
      status: st
    });
  }
  await DentalLabOrder.insertMany(labOrdersToSeed);

  // 16. Expenses (10 in medium, 100 in large covering all 7 categories & 4 payment modes)
  const expCategories = ['lab_bills', 'materials_stock', 'equipment_maintenance', 'rent_utilities', 'staff_refreshments', 'marketing', 'other'] as const;
  const expModes = ['upi', 'bank_transfer', 'cash', 'card'] as const;
  const expsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const cat = expCategories[i % expCategories.length];
    const mode = expModes[i % expModes.length];
    expsToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      title: `${cat.replace('_', ' ')} Settlement #${i + 1}`,
      category: cat,
      amount: 1850 + (i % 7) * 2400,
      vendorName: vendorsToSeed[i % vendorsToSeed.length].name,
      date: slotDate(-(i % 15), 11, 0),
      paymentMode: mode,
      invoiceRef: `VND-DEN-${8800 + i}`,
      isRecurring: cat === 'rent_utilities'
    });
  }
  await DentalExpense.insertMany(expsToSeed);

  // 17. Insurance Claims (10 in medium, 100 in large covering all 5 statuses)
  const claimStatuses = ['settled', 'submitted', 'pre_authorized', 'approved', 'rejected'] as const;
  const tpaNames = ['Star Health TPA', 'Bajaj Allianz Health', 'MediBuddy Corporate', 'HDFC ERGO', 'ICICI Lombard'];
  const claimsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const cust = findCust(i);
    const inv = insertedInvoices[i % insertedInvoices.length];
    const st = claimStatuses[i % claimStatuses.length];
    const claimAmt = 6500 + (i % 5) * 4500;
    claimsToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      invoiceId: String(inv._id),
      invoiceNumber: inv.invoiceNumber,
      customerId: cust.id,
      patientName: cust.name,
      patientPhone: cust.phone,
      tpaName: tpaNames[i % tpaNames.length],
      policyNumber: `TPA-POL-${88210 + i}`,
      preAuthCode: st !== 'submitted' && st !== 'rejected' ? `PA-DEN-${440 + i}` : undefined,
      claimAmount: claimAmt,
      approvedAmount: st === 'approved' || st === 'settled' || st === 'pre_authorized' ? Math.round(claimAmt * 0.9) : undefined,
      settledAmount: st === 'settled' ? Math.round(claimAmt * 0.9) : undefined,
      patientCoPay: Math.round(claimAmt * 0.1),
      status: st,
      claimReferenceNumber: `CLM-2026-${901 + i}`,
      settledAt: st === 'settled' ? slotDate(0, 9, 0) : undefined,
      rejectionReason: st === 'rejected' ? 'Cosmetic exclusion clause 4.2' : undefined
    });
  }
  await DentalInsuranceClaim.insertMany(claimsToSeed);

  // 18. Stock Transfers (10 in medium, 100 in large; always linked to primaryBranchId so Calicut view sees all 10 / 100)
  const trfStatuses = ['in_transit', 'received', 'requested', 'cancelled'] as const;
  const transfersToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const invItem = insertedInventory[i % insertedInventory.length];
    const st = trfStatuses[i % trfStatuses.length];
    const peerBranch = i % 2 === 0 ? 'branch_kochi' : 'branch_bangalore';
    const isOutbound = i % 3 !== 2;
    transfersToSeed.push({
      tenantId,
      fromBranchId: isOutbound ? primaryBranchId : peerBranch,
      toBranchId: isOutbound ? peerBranch : primaryBranchId,
      items: [{ inventoryItemId: String(invItem._id), itemName: invItem.name, sku: invItem.sku, quantity: 2 + (i % 4), unit: invItem.unit }],
      status: st,
      requestedBy: staffToSeed[i % staffToSeed.length].name,
      dispatchedAt: st === 'in_transit' || st === 'received' ? slotDate(-1, 9, 0) : undefined,
      receivedAt: st === 'received' ? slotDate(0, 12, 0) : undefined,
      notes: st === 'cancelled' ? 'Replenished directly from distributor' : `Inter-branch manifest #${101 + i}`
    });
  }
  await DentalStockTransfer.insertMany(transfersToSeed);

  // 19. Clinical Media (10 in medium, 100 in large covering all 5 categories & both sources)
  const mediaCats = ['iopa', 'opg', 'cbct', 'intraoral', 'document'] as const;
  const mediaUrls = [
    'https://images.unsplash.com/photo-1606811841689-23dfddce3e95?w=800&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?w=800&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=800&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1629909613654-28e377c37b09?w=800&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1586281380349-632531db7ed4?w=800&auto=format&fit=crop'
  ];
  const mediaToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const cust = findCust(i);
    const cat = mediaCats[i % mediaCats.length];
    mediaToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      customerId: cust.id,
      patientName: cust.name,
      toothNumbers: [fdiPool[i % 20]],
      category: cat,
      url: mediaUrls[i % mediaUrls.length],
      mimeType: cat === 'document' ? 'application/pdf' : 'image/jpeg',
      caption: `${cat.toUpperCase()} clinical capture for ${cust.name} (Tooth #${fdiPool[i % 20]})`,
      source: i % 3 === 0 ? ('whatsapp' as const) : ('upload' as const)
    });
  }
  await DentalClinicalMedia.insertMany(mediaToSeed);

  // 20. Consent Forms (10 in medium, 100 in large covering all 6 formTypes & 3 statuses)
  const formTypes = ['rct_consent', 'surgical_extraction', 'implant_consent', 'ortho_agreement', 'general_intake', 'post_op_care'] as const;
  const consentStatuses = ['signed', 'signed', 'pending_signature', 'declined'] as const;
  const consentsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const cust = findCust(i);
    const ft = formTypes[i % formTypes.length];
    const st = consentStatuses[i % consentStatuses.length];
    consentsToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      patientId: cust.id,
      patientName: cust.name,
      patientPhone: cust.phone,
      formType: ft,
      title: `Digital Informed Consent (${ft.replace('_', ' ').toUpperCase()})`,
      doctorName: (activeDoctors[i % activeDoctors.length] || staffToSeed[0]).name,
      content: 'Informed clinical risks, post-op instructions, and fee disclosure acknowledged.',
      status: st,
      signedAt: st === 'signed' ? slotDate(-(i % 5), 10, 0) : undefined,
      signatureDataUrl: st === 'signed' ? 'Signed digitally via Reception Tablet' : undefined,
      dispatchedViaWhatsApp: true
    });
  }
  await DentalConsentForm.insertMany(consentsToSeed);

  // 21. Sterilization Cycles (10 in medium, 100 in large)
  const sterToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const failRun = i % 19 === 18;
    sterToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      cycleNumber: `AC-2026-${201 + i}`,
      autoclaveUnit: i % 2 === 0 ? 'W&H Lisa Class-B #1' : 'Runyes Class-B #2',
      cassetteIds: [`ENDO-CAS-${10 + i}`, `SURG-CAS-${20 + i}`],
      temperatureCelsius: i % 2 === 0 ? 134 : 121,
      pressurePsi: i % 2 === 0 ? 30 : 15,
      durationMinutes: i % 2 === 0 ? 18 : 30,
      chemicalIndicatorResult: failRun ? ('fail' as const) : ('pass' as const),
      sporeTestResult: failRun ? ('fail' as const) : i % 4 === 1 ? ('pending' as const) : ('pass' as const),
      operatorStaffId: 'staff_anitha',
      operatorName: 'Anitha R',
      signedOffAt: slotDate(-(i % 7), 8, 45),
      notes: failRun ? 'Quarantined cassette — gasket replaced & re-autoclaved' : 'Bowie-Dick indicator validated'
    });
  }
  await DentalSterilizationCycle.insertMany(sterToSeed);

  // 22. Holidays (10 in medium, 100 in large across all 3 types; visible on primary branch & all)
  const holTypes = ['clinic_holiday', 'doctor_leave', 'emergency_closure'] as const;
  const holsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const ht = holTypes[i % holTypes.length];
    const doc = activeDoctors[i % activeDoctors.length] || staffToSeed[0];
    holsToSeed.push({
      tenantId,
      branchId: ht === 'clinic_holiday' ? 'all' : primaryBranchId,
      date: slotDate(7 + i * 2, 0, 0).toISOString().split('T')[0],
      name: ht === 'clinic_holiday' ? `Public Holiday #${i + 1}` : ht === 'doctor_leave' ? `${doc.name} Conference Leave #${i + 1}` : `Scheduled Power Maintenance #${i + 1}`,
      type: ht,
      doctorId: ht === 'doctor_leave' ? doc.staffId : undefined,
      doctorName: ht === 'doctor_leave' ? doc.name : undefined,
      isRecurringAnnual: ht === 'clinic_holiday',
      notes: ht === 'emergency_closure' ? 'Half-day transformer service window' : undefined
    });
  }
  await DentalHoliday.insertMany(holsToSeed);

  // 23. Payroll (10 in medium, 100 in large; 1 per seeded staff member on monthStr -> unique { tenantId, staffId, month })
  const payStatuses = ['paid', 'pending_approval', 'draft'] as const;
  const payrollPayModes = ['bank_transfer', 'upi', 'cash', 'cheque'] as const;
  const payToSeed = staffToSeed.slice(0, targetCount).map((st, idx) => {
    const base = st.staffId.startsWith('doc_') ? 68000 + (idx % 3) * 12000 : 24000 + (idx % 3) * 4000;
    const comm = st.staffId.startsWith('doc_') ? 8500 + idx * 450 : 0;
    const bonus = idx % 2 === 0 ? 2000 : 0;
    const stPay = payStatuses[idx % payStatuses.length];
    return {
      tenantId,
      staffId: st.staffId,
      staffName: st.name,
      role: st.designation,
      month: monthStr,
      baseSalary: base,
      procedureCommissions: comm,
      bonus,
      deductions: 0,
      netPayout: base + comm + bonus,
      status: stPay,
      payoutDate: stPay === 'paid' ? slotDate(-2, 12, 0) : undefined,
      paymentMode: payrollPayModes[idx % payrollPayModes.length],
      transactionRef: stPay === 'paid' ? `NEFT-DEN-${901 + idx}` : undefined
    };
  });
  await DentalPayroll.insertMany(payToSeed);

  // 24. Audit Logs (10 in medium, 100 in large)
  const auditActions: DentalAuditAction[] = ['DISCOUNT_OVERRIDE', 'STOCK_ADJUSTMENT', 'CHAIR_MAINTENANCE', 'INVOICE_EDIT', 'PRICE_MODIFIED', 'HOLIDAY_ADDED'];
  const auditEntities: DentalAuditEntityType[] = ['invoice', 'inventory', 'chair', 'invoice', 'service', 'holiday'];
  const auditResStatuses = ['resolved', 'open', 'investigating', 'archived'] as const;
  const auditsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const inv = insertedInvoices[i % insertedInvoices.length];
    const stRes = auditResStatuses[i % auditResStatuses.length];
    auditsToSeed.push({
      tenantId,
      branchId: primaryBranchId,
      action: auditActions[i % auditActions.length],
      entityType: auditEntities[i % auditEntities.length],
      entityId: String(inv._id),
      entityLabel: inv.invoiceNumber,
      actorId: 'doc_manoj',
      actorName: 'Dr. Manoj',
      actorRole: 'Senior Dentist',
      diff: { before: { discountTotal: 0 }, after: { discountTotal: 500 } },
      resolutionStatus: stRes,
      resolutionNote: stRes === 'resolved' ? 'Approved clinical privilege adjustment' : undefined,
      resolvedAt: stRes === 'resolved' ? now : undefined
    });
  }
  await DentalAuditLog.insertMany(auditsToSeed);

  return {
    size,
    branchesCount: targetCount,
    staffCount: targetCount,
    chairsCount: targetCount,
    servicesCount: targetCount,
    inventoryCount: insertedInventory.length,
    appointmentsCount: insertedAppts.length,
    invoicesCount: insertedInvoices.length,
    patientsCount: dentalCustomers.length,
    toothRecordsCount: teethToSeed.length,
    treatmentPlansCount: targetCount,
    prescriptionsCount: targetCount,
    vendorsCount: targetCount,
    labOrdersCount: targetCount,
    expensesCount: targetCount,
    claimsCount: targetCount,
    transfersCount: targetCount,
    mediaCount: targetCount,
    consentsCount: targetCount,
    sterilizationCount: targetCount,
    holidaysCount: targetCount,
    attendanceCount: attToSeed.length,
    payrollCount: payToSeed.length,
    auditLogsCount: targetCount
  };
}
