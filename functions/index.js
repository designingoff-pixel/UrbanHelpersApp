/**
 * Urban Helpers — Server-Triggered Cloud Functions
 * Dispatches reliable FCM & Expo Push Notifications across all device states:
 * - Foreground
 * - Background
 * - Minimized
 * - Screen Locked
 * - Completely Closed / Terminated (Cold Boot)
 */

const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

const FCM_LEGACY_KEY = "AIzaSyDhkD-wS-wCc2ZlMbHSNTEp3MFxSrLIUQY";

/**
 * Universal Server Push Dispatcher
 * Automatically detects whether token is an Expo Push Token or native FCM device token.
 */
async function sendServerPush(targetToken, payload) {
  if (!targetToken) {
    console.log("[sendServerPush] No token provided, skipping push.");
    return false;
  }

  const { title, body, channelId = "services", data = {} } = payload;
  const isExpo = targetToken.startsWith("ExponentPushToken[") || targetToken.startsWith("ExpoPushToken[");

  if (isExpo) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: targetToken,
          title,
          body,
          sound: "default",
          priority: "high",
          channelId,
          _displayInForeground: true,
          data,
        }),
      });
      const result = await response.json();
      console.log("[sendServerPush] Expo push delivered:", result);
      return response.ok;
    } catch (err) {
      console.error("[sendServerPush] Expo push error:", err);
      return false;
    }
  } else {
    // Native FCM device token: Use Firebase Admin SDK messaging first, fallback to REST
    try {
      const message = {
        token: targetToken,
        notification: {
          title,
          body,
        },
        android: {
          priority: "high",
          notification: {
            channelId,
            sound: "default",
            priority: "max",
            visibility: "public",
          },
        },
        data: Object.entries(data).reduce((acc, [k, v]) => {
          acc[k] = typeof v === "string" ? v : JSON.stringify(v);
          return acc;
        }, { channelId }),
      };

      const resp = await admin.messaging().send(message);
      console.log("[sendServerPush] Admin FCM push delivered:", resp);
      return true;
    } catch (adminErr) {
      console.warn("[sendServerPush] Admin SDK FCM failed, attempting REST fallback:", adminErr.message);
      try {
        const restResponse = await fetch("https://fcm.googleapis.com/fcm/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `key=${FCM_LEGACY_KEY}`,
          },
          body: JSON.stringify({
            to: targetToken,
            priority: "high",
            notification: {
              title,
              body,
              sound: "default",
              android_channel_id: channelId,
            },
            data: {
              ...data,
              channelId,
            },
          }),
        });
        const restData = await restResponse.json();
        console.log("[sendServerPush] FCM REST fallback delivered:", restData);
        return restResponse.ok;
      } catch (restErr) {
        console.error("[sendServerPush] FCM REST fallback failed:", restErr);
        return false;
      }
    }
  }
}

/**
 * Send push notification to a Customer by UID
 */
async function notifyCustomer(customerId, payload) {
  if (!customerId) return false;
  try {
    const userSnap = await db.collection("users").doc(customerId).get();
    if (!userSnap.exists) {
      console.warn("[notifyCustomer] User doc does not exist:", customerId);
      return false;
    }
    const userData = userSnap.data() || {};
    const token = userData.expoPushToken || userData.pushToken || userData.fcmToken;
    if (!token) {
      console.warn("[notifyCustomer] User has no push token:", customerId);
      return false;
    }
    return await sendServerPush(token, {
      ...payload,
      channelId: payload.channelId || "services",
      data: {
        screen: payload.screen || "MyBookings",
        bookingId: payload.bookingId,
        ...(payload.data || {}),
      },
    });
  } catch (err) {
    console.error("[notifyCustomer] Error:", err);
    return false;
  }
}

/**
 * Send push notification to a Vendor by UID / VendorId
 */
async function notifyVendor(vendorId, payload) {
  if (!vendorId) return false;
  try {
    const vendorSnap = await db.collection("vendors").doc(vendorId).get();
    if (!vendorSnap.exists) {
      console.warn("[notifyVendor] Vendor doc does not exist:", vendorId);
      return false;
    }
    const vendorData = vendorSnap.data() || {};
    const token = vendorData.expoPushToken || vendorData.pushToken || vendorData.fcmToken;
    if (!token) {
      console.warn("[notifyVendor] Vendor has no push token:", vendorId);
      return false;
    }
    return await sendServerPush(token, {
      ...payload,
      channelId: payload.channelId || "urgent-orders",
      data: {
        screen: payload.screen || "HomeScreen",
        bookingId: payload.bookingId,
        ...(payload.data || {}),
      },
    });
  } catch (err) {
    console.error("[notifyVendor] Error:", err);
    return false;
  }
}

/**
 * Cloud Function: Triggered when a new booking is created in Firestore
 */
exports.onBookingCreated = functions.firestore
  .document("bookings/{bookingId}")
  .onCreate(async (snap, context) => {
    const bookingId = context.params.bookingId;
    const booking = snap.data();
    if (!booking) return null;

    const serviceName = booking.subServiceName || booking.serviceCategory || "Service Request";
    const customerId = booking.userId || booking.customerId;
    const vendorId = booking.vendorId;

    console.log(`[onBookingCreated] Processing booking #${bookingId}`);

    // If vendor was assigned directly at creation
    if (vendorId) {
      await notifyVendor(vendorId, {
        title: `⚡ New Order Assigned: ${serviceName}`,
        body: `You have been assigned booking #${bookingId.slice(-8).toUpperCase()}. Open app to review & accept.`,
        bookingId,
        screen: "HomeScreen",
        channelId: "urgent-orders",
        data: { type: "new_order", bookingId },
      });
    }

    // Customer confirmation push
    if (customerId) {
      await notifyCustomer(customerId, {
        title: "Booking Received! 🛠️",
        body: `Your request for ${serviceName} is received. We're matching you with the best professional.`,
        bookingId,
        screen: "MyBookings",
        channelId: "services",
        data: { bookingId, type: "booking_created" },
      });
    }

    return null;
  });

/**
 * Cloud Function: Triggered whenever a booking document is updated in Firestore
 * Handles all state transitions: assigned, accepted, en_route, arrived, in_progress, completed, cancelled
 */
exports.onBookingUpdated = functions.firestore
  .document("bookings/{bookingId}")
  .onUpdate(async (change, context) => {
    const bookingId = context.params.bookingId;
    const before = change.before.data() || {};
    const after = change.after.data() || {};

    const prevStatus = before.status;
    const newStatus = after.status;
    const prevVendorId = before.vendorId;
    const newVendorId = after.vendorId;

    // Skip if status and vendor assignment haven't changed
    if (prevStatus === newStatus && prevVendorId === newVendorId) {
      return null;
    }

    // Strict Enforcement: Prevent vendor cancellation after acceptance
    const acceptedStatuses = ["accepted", "en_route", "arrived", "in_progress", "service_ended", "completed"];
    if (newStatus === "cancelled" && (after.cancelledBy === "vendor" || after.rejectedBy != null) && acceptedStatuses.includes(prevStatus)) {
      console.error(`[SECURITY ALERT] Vendor ${after.cancelledVendorId || after.vendorId || after.rejectedBy} attempted to cancel accepted booking #${bookingId}! Automatically reverting to "${prevStatus}".`);
      await change.after.ref.update({
        status: prevStatus,
        cancelledAt: admin.firestore.FieldValue.delete(),
        cancelledBy: admin.firestore.FieldValue.delete(),
        cancelledVendorId: admin.firestore.FieldValue.delete(),
        cancellationReason: admin.firestore.FieldValue.delete(),
        rejected: admin.firestore.FieldValue.delete(),
        rejectedBy: admin.firestore.FieldValue.delete(),
        rejectedByName: admin.firestore.FieldValue.delete(),
        rejectedAt: admin.firestore.FieldValue.delete(),
        securityViolation: "Vendor cancelled after acceptance - automatically reverted by server.",
      });
      return null;
    }

    const serviceName = after.subServiceName || after.serviceCategory || "Home Service";
    const customerId = after.userId || after.customerId;
    const vendorName = after.vendorName || "Service Partner";
    const otp = after.otp ? String(after.otp) : "";

    console.log(`[onBookingUpdated] Booking #${bookingId} status change: "${prevStatus}" -> "${newStatus}"`);

    // 1. Vendor Assigned or Accepted
    if (
      (newStatus === "assigned" || newStatus === "accepted") &&
      (prevStatus !== "assigned" && prevStatus !== "accepted" || prevVendorId !== newVendorId)
    ) {
      // Notify customer that helper is assigned
      if (customerId) {
        await notifyCustomer(customerId, {
          title: "Helper Assigned! 🎉",
          body: `${vendorName} has been assigned for your ${serviceName}.`,
          bookingId,
          screen: "LiveTracking",
          channelId: "services",
          data: { bookingId, screen: "LiveTracking", vendorName },
        });
      }

      // Notify vendor if newly assigned
      if (newVendorId && newVendorId !== prevVendorId) {
        await notifyVendor(newVendorId, {
          title: `⚡ New Order Assigned: ${serviceName}`,
          body: `You have been assigned booking #${bookingId.slice(-8).toUpperCase()}. Open app to review & accept.`,
          bookingId,
          screen: "HomeScreen",
          channelId: "urgent-orders",
          data: { bookingId, type: "new_order" },
        });
      }
    }

    // 2. Vendor En Route ("en_route" / "on_the_way")
    if (newStatus === "en_route" && prevStatus !== "en_route") {
      if (customerId) {
        await notifyCustomer(customerId, {
          title: "Helper On The Way! 🚗",
          body: `${vendorName} is en route to your service address.`,
          bookingId,
          screen: "LiveTracking",
          channelId: "services",
          data: { bookingId, screen: "LiveTracking" },
        });
      }
    }

    // 3. Vendor Arrived at Location ("arrived")
    if (newStatus === "arrived" && prevStatus !== "arrived") {
      if (customerId) {
        const otpText = otp ? ` Share OTP ${otp} with your helper to start.` : "";
        await notifyCustomer(customerId, {
          title: "Helper Arrived at Your Door! 📍",
          body: `${vendorName} has arrived.${otpText}`,
          bookingId,
          screen: "LiveTracking",
          channelId: "services",
          data: { bookingId, screen: "LiveTracking", otp },
        });
      }
    }

    // 4. Service In Progress ("in_progress")
    if (newStatus === "in_progress" && prevStatus !== "in_progress") {
      if (customerId) {
        await notifyCustomer(customerId, {
          title: "Service Started ⏱️",
          body: `${vendorName} has begun work on your ${serviceName}.`,
          bookingId,
          screen: "ServiceInProgress",
          channelId: "services",
          data: { bookingId, screen: "ServiceInProgress" },
        });
      }
    }

    // 5. Stage 1: Vendor Work Submitted for Customer Review ("pending_customer_review" / "service_ended")
    if (
      (newStatus === "pending_customer_review" || newStatus === "service_ended") &&
      prevStatus !== "pending_customer_review" &&
      prevStatus !== "service_ended"
    ) {
      if (customerId) {
        await notifyCustomer(customerId, {
          title: "Work Submitted for Review! 📋",
          body: `${vendorName} has finished work on your ${serviceName} and submitted verification photos. Tap here to review & verify.`,
          bookingId,
          screen: "RatingFeedback",
          channelId: "services",
          data: {
            bookingId,
            screen: "RatingFeedback",
            categoryId: after.serviceCategory,
            subServiceId: after.subServiceName,
            vendorName,
          },
        });
      }
    }

    // 6. Stage 2: Customer Review Submitted & Service Completed ("completed")
    if (newStatus === "completed" && prevStatus !== "completed") {
      // Notify Vendor that service is verified and approved
      if (after.vendorId) {
        await notifyVendor(after.vendorId, {
          title: "Service Approved & Completed! 🌟",
          body: `Customer has verified your work for ${serviceName}. Your earnings have been credited.`,
          bookingId,
          screen: "Complete",
          channelId: "urgent-orders",
          data: { bookingId, type: "service_completed" },
        });
      }

      // Notify Customer with receipt
      if (customerId) {
        await notifyCustomer(customerId, {
          title: "Service Completed! ✨",
          body: `Thank you for reviewing your ${serviceName}. Your receipt is ready.`,
          bookingId,
          screen: "ServiceCompleted",
          channelId: "services",
          data: {
            bookingId,
            screen: "ServiceCompleted",
            categoryId: after.serviceCategory,
            subServiceId: after.subServiceName,
          },
        });
      }
    }

    // 6. Booking Cancelled ("cancelled")
    if (newStatus === "cancelled" && prevStatus !== "cancelled") {
      const reason = after.cancellationReason || "Service cancelled.";
      if (customerId) {
        await notifyCustomer(customerId, {
          title: "Booking Cancelled ❌",
          body: `Booking #${bookingId.slice(-8).toUpperCase()} was cancelled. ${reason}`,
          bookingId,
          screen: "MyBookings",
          channelId: "services",
          data: { bookingId, screen: "MyBookings" },
        });
      }
      if (newVendorId) {
        await notifyVendor(newVendorId, {
          title: "Order Cancelled",
          body: `Booking #${bookingId.slice(-8).toUpperCase()} has been cancelled.`,
          bookingId,
          screen: "HomeScreen",
          channelId: "urgent-orders",
          data: { bookingId },
        });
      }
    }

    return null;
  });

/**
 * Callable Function: Broadcast notification to all mobile users or targeted audience
 */
exports.sendBroadcastNotification = functions.https.onCall(async (data, context) => {
  const { title, body, channelId = "services", screen = "HomeDashboard" } = data;
  if (!title || !body) {
    throw new functions.https.HttpsError("invalid-argument", "Title and Body are required.");
  }

  const usersSnap = await db.collection("users").get();
  let sentCount = 0;

  const pushPromises = [];
  usersSnap.forEach((doc) => {
    const u = doc.data();
    const token = u.expoPushToken || u.pushToken || u.fcmToken;
    if (token) {
      pushPromises.push(
        sendServerPush(token, {
          title,
          body,
          channelId,
          data: { screen },
        }).then((ok) => {
          if (ok) sentCount++;
        })
      );
    }
  });

  await Promise.allSettled(pushPromises);
  return { success: true, delivered: sentCount, totalUsers: usersSnap.size };
});

/**
 * Callable Function: cancelVendorBooking
 * Securely processes vendor cancellation with strict server-side validation.
 * Rejects any cancellation attempt if the booking was already accepted.
 */
exports.cancelVendorBooking = functions.https.onCall(async (data, context) => {
  const { bookingId, vendorId } = data || {};
  if (!bookingId) {
    throw new functions.https.HttpsError("invalid-argument", "Booking ID is required.");
  }
  const callerVendorId = (context.auth && context.auth.uid) || vendorId;
  if (!callerVendorId) {
    throw new functions.https.HttpsError("unauthenticated", "Vendor identity required.");
  }

  const bRef = db.collection("bookings").doc(bookingId);
  const bSnap = await bRef.get();
  if (!bSnap.exists) {
    throw new functions.https.HttpsError("not-found", "Booking not found.");
  }
  const bData = bSnap.data();

  // Strict business rule: reject if already accepted
  const acceptedStatuses = ["accepted", "en_route", "arrived", "in_progress", "service_ended", "completed"];
  if (acceptedStatuses.includes(bData.status)) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Vendors are strictly prohibited from cancelling a service booking after accepting it."
    );
  }

  // Must be in requested or assigned status
  if (bData.status !== "requested" && bData.status !== "assigned") {
    throw new functions.https.HttpsError(
      "failed-precondition",
      `Booking in status "${bData.status}" cannot be cancelled by vendor.`
    );
  }

  // Mark cancelled before acceptance
  await bRef.update({
    status: "cancelled",
    cancelledAt: admin.firestore.FieldValue.serverTimestamp(),
    cancelledBy: "vendor",
    cancelledVendorId: callerVendorId,
    rejected: true,
    rejectedAt: admin.firestore.FieldValue.serverTimestamp(),
    cancellationReason: "Declined by vendor partner before acceptance",
  });

  return { success: true };
});

