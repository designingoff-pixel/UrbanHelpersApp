// Simple reactive store — no Redux needed for this scale
import { MOCK_NOTIFICATIONS, MOCK_VENDOR } from '../data/mockData';
import { Job, JobStatus, Vendor, Notification } from '../data/types';
import { FirestoreBooking, rejectAssignmentDueToBlock } from '../services/firestoreService';

type Listener = () => void;

class AppStore {
  vendor: Vendor = { ...MOCK_VENDOR, isOnline: true, isLocked: false, skippedCount: 0 };
  jobs: Job[] = [];
  notifications: Notification[] = [];
  currentJobId: string | null = null;
  recordingSeconds: number = 0;
  isRecording: boolean = false;

  // ── Cancellation tracking (3 cancels in 7 days → temp block) ─────────────
  cancelCount: number = 0;          // cancellations in current 7-day window
  cancelWeekStart: number = Date.now(); // timestamp when the current window started
  readonly CANCEL_LIMIT = 3;        // block threshold
  readonly CANCEL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days in ms

  // ── Firebase identity ─────────────────────────────────────────────────────
  firebaseUid: string | null = null;   // Firebase Auth UID (= vendorId in Firestore)
  vendorId: string | null = null;      // same value, explicit alias for clarity
  isFirebaseReady: boolean = false;    // true once auth + Firestore listener running

  private _listeners: Set<Listener> = new Set();

  subscribe(fn: Listener): () => void {
    this._listeners.add(fn);
    return () => { this._listeners.delete(fn); };
  }

  notify() {
    this._listeners.forEach(fn => fn());
  }

  // ── Called by LoginScreen after Firebase Auth succeeds ───────────────────
  setFirebaseUser(uid: string, displayName: string, mobile: string) {
    this.firebaseUid     = uid;
    this.vendorId        = uid;
    this.isFirebaseReady = true;
    this.vendor.vendorId = uid;
    if (displayName) this.vendor.name = displayName;
    if (mobile)      this.vendor.mobile = mobile;
    this.notify();
  }

  // ── Update vendor profile from live Firestore /vendors/{id} ──────────────
  syncVendorProfile(data: any) {
    if (!data) return;
    if (typeof data.rating === 'number') this.vendor.rating = data.rating;
    if (data.name) this.vendor.name = data.name;
    if (data.mobile) this.vendor.mobile = data.mobile;
    if (data.avatar) this.vendor.avatar = data.avatar;
    if (data.services) this.vendor.services = data.services;
    if (data.serviceArea) this.vendor.serviceArea = data.serviceArea;
    if (data.serviceRadius) this.vendor.serviceRadius = data.serviceRadius;

    const now = Date.now();
    let blockedAtMs = 0;
    if (data.blockedAt) {
      if (typeof data.blockedAt.toMillis === 'function') blockedAtMs = data.blockedAt.toMillis();
      else if (typeof data.blockedAt === 'number') blockedAtMs = data.blockedAt;
      else if (data.blockedAt.seconds) blockedAtMs = data.blockedAt.seconds * 1000;
      else if (typeof data.blockedAt === 'string') {
        const p = new Date(data.blockedAt).getTime();
        if (!isNaN(p)) blockedAtMs = p;
      }
    }

    let blockExpiresAtMs = 0;
    if (data.blockExpiresAt) {
      if (typeof data.blockExpiresAt.toMillis === 'function') blockExpiresAtMs = data.blockExpiresAt.toMillis();
      else if (typeof data.blockExpiresAt === 'number') blockExpiresAtMs = data.blockExpiresAt;
      else if (data.blockExpiresAt.seconds) blockExpiresAtMs = data.blockExpiresAt.seconds * 1000;
      else if (typeof data.blockExpiresAt === 'string') {
        const p = new Date(data.blockExpiresAt).getTime();
        if (!isNaN(p)) blockExpiresAtMs = p;
      }
    } else if (blockedAtMs > 0) {
      blockExpiresAtMs = blockedAtMs + this.CANCEL_WINDOW_MS;
    }

    const cCount = Math.min(this.CANCEL_LIMIT, typeof data.cancelCount === 'number' ? data.cancelCount : 0);
    const sCount = Math.min(3, typeof data.skippedCount === 'number' ? data.skippedCount : 0);
    this.cancelCount = cCount;
    this.vendor.cancelCount = cCount;
    this.vendor.skippedCount = sCount;
    this.vendor.blockedAt = blockedAtMs || undefined;
    this.vendor.blockExpiresAt = blockExpiresAtMs || undefined;

    const is7DaysExpired = blockExpiresAtMs > 0 && now >= blockExpiresAtMs;
    const isExplicitlyActive = data.status === 'active' && !data.isBlocked && !data.isLocked && cCount < this.CANCEL_LIMIT && sCount < 3;

    if (isExplicitlyActive || (is7DaysExpired && cCount < this.CANCEL_LIMIT && sCount < 3)) {
      this.vendor.isLocked = false;
      this.vendor.isBlocked = false;
      this.vendor.status = 'active';
      this.vendor.lockReason = undefined;
    } else {
      const isBlockState =
        data.isBlocked === true ||
        data.isLocked === true ||
        data.status === 'locked' ||
        data.status === 'blocked' ||
        cCount >= this.CANCEL_LIMIT ||
        sCount >= 3;

      if (isBlockState) {
        this.vendor.isLocked = true;
        this.vendor.isBlocked = true;
        this.vendor.isOnline = false;
        this.vendor.status = 'locked';
        this.vendor.lockReason =
          data.lockReason || `Profile temporarily blocked: ${this.CANCEL_LIMIT} job cancellations recorded in 7 days. Contact Admin to unlock.`;
      }
    }

    if (data.documents) {
      this.vendor.documents = data.documents;
    }
    this.notify();
  }

  // ── Authoritative Block Check Helper ────────────────────────────────────
  isVendorBlocked(): boolean {
    return (
      this.vendor.isLocked === true ||
      this.vendor.isBlocked === true ||
      this.vendor.status === 'locked' ||
      (this.vendor.status as any) === 'blocked' ||
      this.cancelCount >= this.CANCEL_LIMIT ||
      (this.vendor.cancelCount || 0) >= this.CANCEL_LIMIT
    );
  }

  // ── Sync New Requests ────────────────────────────────────────────────────
  syncNewRequests(firestoreJobs: FirestoreBooking[]) {
    const isVendorBlocked = this.isVendorBlocked();

    if (isVendorBlocked) {
      this.jobs = this.jobs.filter(j => j.status !== 'NEW_REQUEST');
      this.notify();
      return;
    }

    const otherJobs = this.jobs.filter(j => j.status !== 'NEW_REQUEST');
    const now = Date.now();
    const fresh = firestoreJobs.filter(b => {
      if (b.status === 'cancelled' || b.status === 'completed' || b.rejected === true) return false;
      let sTime = 0;
      if (b.scheduledAt) {
        const d = new Date(b.scheduledAt).getTime();
        if (!isNaN(d)) sTime = d;
      }
      if (sTime > 0 && sTime < (now - 12 * 60 * 60 * 1000)) return false;
      return true;
    });
    const mapped = this._mapFirestore(fresh);
    this.jobs = [...mapped, ...otherJobs];
    this.notify();
  }

  // ── Sync Assigned & Completed Jobs ───────────────────────────────────────
  syncAssignedJobs(firestoreJobs: FirestoreBooking[]) {
    const isVendorBlocked =
      this.vendor.isLocked ||
      this.vendor.isBlocked ||
      this.vendor.status === 'locked' ||
      this.cancelCount >= this.CANCEL_LIMIT ||
      (this.vendor.cancelCount || 0) >= this.CANCEL_LIMIT;

    if (isVendorBlocked) {
      // Vendor is blocked: safely reject any incoming new assignments or requests back to Admin
      firestoreJobs.forEach((fb) => {
        if (fb.status === 'assigned' || fb.status === 'requested') {
          if (this.vendorId) {
            rejectAssignmentDueToBlock(fb.id, this.vendorId).catch(() => {});
          }
        }
      });
      // Do not allow new requests or assignments to show in store
      firestoreJobs = firestoreJobs.filter(fb => fb.status !== 'assigned' && fb.status !== 'requested');
    }

    const mapped = this._mapFirestore(firestoreJobs);
    const mappedIds = new Set(mapped.map(m => m.jobId));
    // Filter out duplicates so accepted jobs leave the requests list cleanly
    const newReqs = isVendorBlocked
      ? []
      : this.jobs.filter(j => j.status === 'NEW_REQUEST' && !mappedIds.has(j.jobId));
    this.jobs = [...mapped, ...newReqs];

    // Compute rolling 7-day cancellation count from Firestore jobs
    const now = Date.now();
    const sevenDaysAgo = now - this.CANCEL_WINDOW_MS;
    const recentVendorCancels = firestoreJobs.filter(b => {
      if (b.status !== 'cancelled') return false;
      if (b.cancelledBy !== 'vendor' && b.cancelledVendorId !== this.vendorId) return false;
      let cTime = now;
      if (b.cancelledAt) {
        cTime = b.cancelledAt.toMillis ? b.cancelledAt.toMillis() : new Date(b.cancelledAt).getTime();
      }
      return cTime >= sevenDaysAgo;
    });

    // Authoritative cancelCount never drops because of client query filtering
    this.cancelCount = Math.min(
      this.CANCEL_LIMIT,
      Math.max(this.cancelCount, this.vendor.cancelCount || 0, recentVendorCancels.length)
    );
    this.vendor.cancelCount = this.cancelCount;

    if (this.cancelCount >= this.CANCEL_LIMIT || isVendorBlocked) {
      this.vendor.isLocked = true;
      this.vendor.isBlocked = true;
      this.vendor.isOnline = false;
      this.vendor.status = 'locked';
      this.vendor.lockReason =
        this.vendor.lockReason ||
        `Profile temporarily blocked: ${this.CANCEL_LIMIT} job cancellations recorded in 7 days. Contact Admin to unlock.`;
    }

    this.notify();
  }

  private _mapFirestore(firestoreJobs: FirestoreBooking[]): Job[] {
    return firestoreJobs.map(fb => {
      const existing = this.jobs.find(j => j.jobId === fb.id);
      let dateStr = 'Today';
      let timeStr = '';
      try {
        if (fb.scheduledAt) {
          const d = new Date(fb.scheduledAt);
          if (!isNaN(d.getTime())) {
            dateStr = d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
            timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
          }
        }
      } catch (_) {
        dateStr = 'Today';
        timeStr = 'Now';
      }

      const isAssigned = fb.status === 'assigned';
      let completedTimestamp = existing?.completedAt;
      const parseTimestamp = (val: any): number | undefined => {
        if (!val) return undefined;
        if (typeof val === 'number') return val;
        if (typeof val.toMillis === 'function') return val.toMillis();
        const parsed = new Date(val).getTime();
        return isNaN(parsed) ? undefined : parsed;
      };

      const fbAny = fb as any;
      if (fb.completedAt) {
        completedTimestamp = parseTimestamp(fb.completedAt) ?? completedTimestamp;
      } else if (fb.serviceEndedAt) {
        completedTimestamp = parseTimestamp(fb.serviceEndedAt) ?? completedTimestamp;
      } else if (fbAny.service_endedAt) {
        completedTimestamp = parseTimestamp(fbAny.service_endedAt) ?? completedTimestamp;
      } else if (fb.status === 'completed' || fb.status === 'service_ended') {
        completedTimestamp = parseTimestamp(fb.createdAt) ?? completedTimestamp ?? Date.now();
      }

      // Preserve coordinates: if Firestore returns 0/missing, fall back to the
      // value we already have in local store so that a status-only update (e.g.
      // verifyOTP writing in_progress) never clears a valid navigation destination.
      const resolvedLat =
        (typeof fb.customerLat === 'number' && fb.customerLat !== 0)
          ? fb.customerLat
          : (existing?.latitude && existing.latitude !== 0 ? existing.latitude : 0);
      const resolvedLng =
        (typeof fb.customerLng === 'number' && fb.customerLng !== 0)
          ? fb.customerLng
          : (existing?.longitude && existing.longitude !== 0 ? existing.longitude : 0);

      // Preserve CUSTOMER_VERIFIED when Firestore fires in_progress before the
      // vendor has pressed "Start Service".  verifyOTP() writes in_progress to
      // Firestore immediately, but the vendor still needs to see the
      // CUSTOMER_VERIFIED state to be able to tap the Start Service button.
      // Once the vendor navigates to ServiceScreen and startRecording() is called,
      // the local status becomes RECORDING_ACTIVE and this guard no longer applies.
      const firestoreMapped = this._mapStatus(fb.status);
      const resolvedStatus: import('../data/types').JobStatus =
        (firestoreMapped === 'SERVICE_STARTED' && existing?.status === 'CUSTOMER_VERIFIED')
          ? 'CUSTOMER_VERIFIED'
          : firestoreMapped;

      return {
        jobId:               fb.id,
        customerId:          fb.customerId,
        customerName:        fb.customerName || 'Customer',
        customerPhone:       fb.customerPhone ?? '',
        customerPhoto:       fb.customerPhoto || fb.customerAvatar || (fb as any).userPhoto || existing?.customerPhoto || null,
        serviceType:         fb.serviceCategory || 'Service',
        serviceName:         fb.subServiceName || fb.serviceCategory || 'Home Service',
        assignmentType:      isAssigned ? ('ADMIN_ASSIGNED' as const) : ('CUSTOMER_REQUEST' as const),
        status:              resolvedStatus,
        date:                dateStr,
        time:                timeStr,
        address:             fb.address || 'Customer Location',
        latitude:            resolvedLat,
        longitude:           resolvedLng,
        distance:            'Nearby',
        estimatedDuration:   '1 hr',
        customerInstructions:'',
        bookingId:           fb.id,
        price:               fb.price || 0,
        discountAmount:      fb.discountAmount || 0,
        paymentStatus:       fb.paymentStatus === 'paid' ? 'PAID' : 'PENDING',
        paymentMethod:       fb.paymentMethod,
        vendorEarnings:      Math.round((fb.price || 0) * 0.8),
        invoiceNumber:       fb.invoiceNumber,
        invoiceTemplateSnapshot: fb.invoiceTemplateSnapshot,
        invoiceDataSnapshot: fb.invoiceDataSnapshot,
        invoiceOverride:     fb.invoiceOverride,
        otp:                 fb.otp ?? '',
        checklist:           (fb.status === 'assigned' || fb.status === 'requested') ? (fb.checklist ?? []) : (fb.checklist ?? existing?.checklist ?? []),
        checklistDone:       (fb.status === 'assigned' || fb.status === 'requested') ? (fb.checklistDone ?? []) : (fb.checklistDone ?? existing?.checklistDone ?? []),
        beforePhoto:         (fb.beforePhoto && !fb.beforePhoto.startsWith('subcollection:')) ? fb.beforePhoto : (existing?.beforePhoto || fb.beforePhoto || null),
        afterPhoto:          (fb.afterPhoto && !fb.afterPhoto.startsWith('subcollection:')) ? fb.afterPhoto : (existing?.afterPhoto || fb.afterPhoto || null),
        createdAt:           Date.now(),
        completedAt:         completedTimestamp,
        rating:              fb.rating,
        review:              fb.review,
        reviewTags:          fb.reviewTags,
        tip:                 fb.tip,
        audioUrl:            (fb.status === 'assigned' || fb.status === 'requested') ? (fb.audioUrl || null) : (fb.audioUrl || existing?.audioUrl),
      } as Job;
    });
  }

  // Map Firestore status string → vendor app JobStatus
  private _mapStatus(s: string): JobStatus {
    const map: Record<string, JobStatus> = {
      requested:   'NEW_REQUEST',
      assigned:    'ADMIN_ASSIGNED',
      accepted:    'ACCEPTED',
      en_route:    'NAVIGATING',
      arrived:     'ARRIVED',
      in_progress: 'SERVICE_STARTED',
      service_ended: 'COMPLETED',
      completed:   'COMPLETED',
      cancelled:   'CANCELLED',
    };
    return map[s] ?? 'NEW_REQUEST';
  }

  getJob(jobId: string): Job | undefined {
    return this.jobs.find(j => j.jobId === jobId);
  }

  getCurrentJob(): Job | undefined {
    return this.currentJobId ? this.getJob(this.currentJobId) : undefined;
  }

  setCurrentJob(jobId: string) {
    this.currentJobId = jobId;
    this.notify();
  }

  updateJobStatus(jobId: string, status: JobStatus, extra?: Partial<Job>) {
    const job = this.jobs.find(j => j.jobId === jobId);
    if (!job) return;
    Object.assign(job, { status, ...extra });
    this.notify();
  }

  toggleChecklist(jobId: string, item: string) {
    const job = this.jobs.find(j => j.jobId === jobId);
    if (!job) return;
    const idx = job.checklistDone.indexOf(item);
    if (idx > -1) job.checklistDone.splice(idx, 1);
    else job.checklistDone.push(item);
    this.notify();
  }

  updateJobPhotos(jobId: string, beforePhoto?: string | null, afterPhoto?: string | null) {
    const job = this.jobs.find(j => j.jobId === jobId);
    if (!job) return;
    if (beforePhoto !== undefined) job.beforePhoto = beforePhoto;
    if (afterPhoto !== undefined) job.afterPhoto = afterPhoto;
    this.notify();
  }

  toggleOnline(isOnline: boolean): boolean {
    // Blocked vendors cannot go online
    if (isOnline && (this.vendor.isLocked || this.vendor.isBlocked || this.cancelCount >= this.CANCEL_LIMIT)) {
      return false;
    }
    this.vendor.isOnline = isOnline;
    this.notify();
    return true;
  }

  // ── Record a vendor cancellation — auto-blocks at 3 in 7 days ────────────
  recordCancellation(): { blocked: boolean; cancelCount: number } {
    const now = Date.now();
    // Cap at CANCEL_LIMIT (3) — Never exceed 3
    this.cancelCount = Math.min(this.CANCEL_LIMIT, this.cancelCount + 1);
    this.vendor.cancelCount = this.cancelCount;

    if (this.cancelCount >= this.CANCEL_LIMIT) {
      this.vendor.isLocked = true;
      this.vendor.isBlocked = true;
      this.vendor.isOnline = false;
      this.vendor.status = 'locked';
      this.vendor.blockedAt = this.vendor.blockedAt || now;
      this.vendor.blockExpiresAt = (this.vendor.blockedAt || now) + this.CANCEL_WINDOW_MS;
      this.vendor.lockReason =
        `Profile temporarily blocked: ${this.CANCEL_LIMIT} job cancellations recorded in 7 days. Contact Admin to unblock or wait for the 7-day window to reset.`;
    }

    this.notify();
    return { blocked: this.cancelCount >= this.CANCEL_LIMIT, cancelCount: this.cancelCount };
  }

  completeJob(jobId: string) {
    const job = this.jobs.find(j => j.jobId === jobId);
    if (!job) return;
    job.status = 'COMPLETED';
    job.completedAt = Date.now();
    job.recordingStoppedAt = Date.now();
    this.isRecording = false;
    this.recordingSeconds = 0;
    this.notify();
  }

  startRecording(jobId: string) {
    this.isRecording = true;
    this.recordingSeconds = 0;
    const job = this.jobs.find(j => j.jobId === jobId);
    if (job) {
      job.status = 'RECORDING_ACTIVE';
      job.recordingStartedAt = Date.now();
      job.serviceStartedAt = Date.now();
    }
    this.notify();
  }

  tickRecording() {
    if (this.isRecording) {
      this.recordingSeconds += 1;
      this.notify();
    }
  }

  markNotificationRead(id: string) {
    const n = this.notifications.find(n => n.id === id);
    if (n) { n.read = true; this.notify(); }
  }

  get unreadCount(): number {
    return this.notifications.filter(n => !n.read).length;
  }

  getJobsForTab(tab: string): Job[] {
    const isVendorBlocked =
      this.vendor.isLocked ||
      this.vendor.isBlocked ||
      this.vendor.status === 'locked' ||
      this.cancelCount >= this.CANCEL_LIMIT ||
      (this.vendor.cancelCount || 0) >= this.CANCEL_LIMIT;

    if (tab === 'requests' && isVendorBlocked) {
      return [];
    }

    const map: Record<string, JobStatus[]> = {
      requests: ['NEW_REQUEST', 'ADMIN_ASSIGNED'],
      upcoming: ['ACCEPTED', 'UPCOMING'],
      active: ['ACCEPTED', 'UPCOMING', 'NAVIGATING', 'ARRIVED', 'OTP_PENDING', 'CUSTOMER_VERIFIED', 'SERVICE_STARTED', 'RECORDING_ACTIVE', 'RECORDING_STOPPED'],
      completed: ['COMPLETED', 'REJECTED', 'CANCELLED'],
    };

    const list = (this.jobs || []).filter(j => (map[tab] || []).includes(j.status));

    // Sort completed orders so the last completed is always on top (above)
    if (tab === 'completed') {
      const getJobCompletedTime = (job: Job): number => {
        if (job.completedAt) {
          const t = typeof job.completedAt === 'number' ? job.completedAt : new Date(job.completedAt).getTime();
          if (!isNaN(t) && t > 0) return t;
        }
        const jAny = job as any;
        const alt = jAny.serviceEndedAt || jAny.service_endedAt || jAny.updatedAt || jAny.createdAt;
        if (alt) {
          if (typeof alt === 'number') return alt;
          if (typeof alt.toMillis === 'function') return alt.toMillis();
          const t = new Date(alt).getTime();
          if (!isNaN(t)) return t;
        }
        return 0;
      };

      return [...list].sort((a, b) => getJobCompletedTime(b) - getJobCompletedTime(a));
    }

    return list;
  }

  get activeJobs(): Job[] {
    return this.getJobsForTab('active');
  }

  get upcomingJobs(): Job[] {
    return this.getJobsForTab('upcoming');
  }

  get requestsJobs(): Job[] {
    return this.getJobsForTab('requests');
  }

  get completedJobs(): Job[] {
    return this.getJobsForTab('completed');
  }

  // ── Computed Stats ──────────────────────────────────────────────────────────
  get effectiveRating(): number {
    const ratedJobs = this.jobs.filter(j => typeof j.rating === 'number' && j.rating > 0);
    if (ratedJobs.length > 0) {
      const sum = ratedJobs.reduce((acc, j) => acc + (j.rating || 5), 0);
      return Number((sum / ratedJobs.length).toFixed(1));
    }
    return this.vendor.rating || 5.0;
  }

  get completedJobsCount(): number {
    return this.jobs.filter(j => j.status === 'COMPLETED').length;
  }

  get totalEarnings(): number {
    return this.jobs.filter(j => j.status === 'COMPLETED').reduce((acc, job) => acc + job.vendorEarnings, 0);
  }

  get todayEarnings(): number {
    return this.jobs
      .filter(j => j.status === 'COMPLETED' && j.date === 'Today')
      .reduce((acc, job) => acc + job.vendorEarnings, 0);
  }
}

export const store = new AppStore();
