// ============================================================
//  Urban Captain Vendor App — Data Types
// ============================================================

export type JobStatus =
  | 'NEW_REQUEST' | 'ACCEPTED' | 'ADMIN_ASSIGNED' | 'UPCOMING'
  | 'NAVIGATING' | 'ARRIVED' | 'OTP_PENDING' | 'CUSTOMER_VERIFIED'
  | 'SERVICE_STARTED' | 'RECORDING_ACTIVE' | 'RECORDING_STOPPED'
  | 'COMPLETED' | 'REJECTED' | 'CANCELLED';

export type AssignmentType = 'CUSTOMER_REQUEST' | 'ADMIN_ASSIGNED';

export interface Job {
  jobId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerPhoto?: string | null;
  customerAvatar?: string | null;
  serviceType: string;
  serviceName: string;
  assignmentType: AssignmentType;
  status: JobStatus;
  date: string;
  time: string;
  address: string;
  latitude: number;
  longitude: number;
  distance: string;
  estimatedDuration: string;
  customerInstructions: string;
  bookingId: string;
  price?: number;
  discountAmount?: number;
  paymentStatus: 'PAID' | 'PENDING';
  paymentMethod?: string;
  vendorEarnings: number;
  invoiceNumber?: string;
  invoiceTemplateSnapshot?: any;
  invoiceDataSnapshot?: any;
  invoiceOverride?: any;
  otp: string;
  checklist: string[];
  checklistDone: string[];
  beforePhoto?: string | null;
  afterPhoto?: string | null;
  createdAt: number;
  acceptedAt?: number;
  arrivedAt?: number;
  serviceStartedAt?: number;
  recordingStartedAt?: number;
  recordingStoppedAt?: number;
  completedAt?: number;
  rating?: number;
  review?: string;
  reviewTags?: string[];
  tip?: string;
  audioUrl?: string;
}

export interface Vendor {
  vendorId: string;
  docId?: string;
  name: string;
  mobile: string;
  email: string;
  rating: number;
  completedJobs: number;
  todayEarnings: number;
  weekEarnings: number;
  monthEarnings: number;
  isOnline: boolean;
  services: string[];
  serviceArea: string;
  serviceRadius: number;
  avatar: string;
  isVerified: boolean;
  isLocked?: boolean;
  isBlocked?: boolean;
  blockedAt?: number;
  blockExpiresAt?: number;
  status?: 'active' | 'locked' | 'suspended';
  lockReason?: string;
  skippedCount?: number;
  cancelCount?: number;
  documents?: {
    aadhaarFront?: string;
    aadhaarBack?: string;
    drivingLicense?: string;
    insurancePolicy?: string;
    profilePhoto?: string;
  };
}

export interface Notification {
  id: string;
  type: 'request' | 'assignment' | 'completed' | 'upcoming' | 'system' | 'safety';
  title: string;
  body: string;
  time: string;
  jobId?: string;
  read: boolean;
  icon: string;
  accentColor: string;
}

export interface AppState {
  vendor: Vendor;
  jobs: Job[];
  notifications: Notification[];
  currentJobId: string | null;
  recordingSeconds: number;
  isRecording: boolean;
}
