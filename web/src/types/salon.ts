export type SalonSubTab =
  | 'dashboard'
  | 'services'
  | 'schedule'
  | 'clients'
  | 'staff'
  | 'pos'
  | 'invoices'
  | 'inventory'
  | 'expenses'
  | 'waitlist'
  | 'loyalty'
  | 'reviews'
  | 'forms';

export interface SalonService {
  _id: string;
  tenantId: string;
  name: string;
  category: string;
  description?: string;
  durationMinutes: number;
  price: number;
  costPrice?: number;
  commissionRate: number; // Percentage, e.g. 15 for 15%
  isActive: boolean;
  bufferTimeMinutes?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonCategory {
  id: string;
  name: string;
  icon?: string;
  count?: number;
}

export interface SalonStylist {
  _id: string;
  tenantId: string;
  name: string;
  phone: string;
  role: string;
  specialties: string[];
  chairNumber: string;
  status: 'available' | 'in_chair' | 'break' | 'off_duty';
  commissionRate: number;
  rating?: number;
}

export interface SalonAppointment {
  _id: string;
  tenantId: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  serviceName: string;
  stylistId: string;
  stylistName: string;
  chairNumber: string;
  scheduledTime: string | Date;
  durationMinutes: number;
  price: number;
  status: 'pending' | 'confirmed' | 'in_chair' | 'completed' | 'cancelled' | 'no_show';
  notes?: string;
}

export interface SalonClientPackage {
  _id: string;
  name: string;
  totalSessions: number;
  remainingSessions: number;
  discountPercentage?: number;
  purchasedAt?: string;
  expiryDate?: string;
  isActive: boolean;
}

export interface SalonClientTreatment {
  date: string;
  serviceName: string;
  stylistName: string;
  price: number;
  notes?: string;
  colorFormula?: string;
}

export interface SalonClient {
  _id: string;
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  gender?: 'female' | 'male' | 'other';
  segment: 'VIP' | 'Regular' | 'New' | 'At-Risk' | 'Inactive';
  membershipTier: 'None' | 'Silver' | 'Gold' | 'Platinum';
  loyaltyPoints: number;
  walletBalance: number;
  totalVisits: number;
  totalSpent: number;
  lastVisit?: string;
  preferredStylist?: string;
  colorFormulaNotes?: string;
  patchTestAlert?: string;
  generalNotes?: string;
  tags: string[];
  packages?: SalonClientPackage[];
  treatmentHistory?: SalonClientTreatment[];
  createdAt?: string;
  updatedAt?: string;
}
