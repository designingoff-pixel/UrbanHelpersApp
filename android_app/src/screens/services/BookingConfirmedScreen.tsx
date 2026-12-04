import React, { useEffect, useState, useRef } from "react";
import {
  View, Text, Pressable, StyleSheet,
  ScrollView, Platform, Image, Alert, Linking, ActivityIndicator, Share, Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import Animated, {
  useSharedValue, useAnimatedStyle,
  withSpring, withDelay, withTiming, withRepeat, withSequence,
  FadeInDown, FadeIn,
} from "react-native-reanimated";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/services/firebase";
import { RootStackParamList } from "@/navigation/types";
import {
  computeCustomerBillTotals,
  generateAndShareInvoicePdf,
  printCustomerInvoiceDocument,
  resolveCustomerBillData,
  resolveEffectiveBookingTemplate,
  shareInvoiceTextReceipt,
  useActiveBillTemplate,
} from "@/services/billTemplateService";
import { useTheme } from "@/context/ThemeContext";
import { SERVICE_CATEGORIES } from "./servicesData";
import VoiceRecorderAwarenessModal from "@/components/VoiceRecorderAwarenessModal";
import {
  sendBookingConfirmation,
  sendBookingPlaced,
  scheduleApplianceRepeatReminder,
  APPLIANCE_REPEAT_INTERVALS,
} from "@/services/notificationService";

type Props = NativeStackScreenProps<RootStackParamList, "BookingConfirmed">;

const DAYS  = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DATES = ["11",  "12",  "13",  "14",  "15",  "16",  "17"];

const TEAL   = "#00bcd4";
const TEAL_D = "#0097a7";



export default function BookingConfirmedScreen({ navigation, route }: Props) {
  const { isDark, colors: themeColors } = useTheme();
  const params = (route.params || {}) as any;
  const initialBookingData = params.booking || {};

  const bookingId = params.bookingId || initialBookingData.bookingId || initialBookingData.id || "AP4" + Math.random().toString(36).substring(2, 7).toUpperCase();
  const [booking, setBooking] = useState<any>(initialBookingData);
  const prevVendorIdRef = useRef<string | null>(initialBookingData.vendorId || null);
  const prevStatusRef = useRef<string | null>(initialBookingData.status || null);

  const rawOtp = booking.otp || params.otp || initialBookingData.otp || "5461";
  const categoryId = params.categoryId || booking.serviceId || initialBookingData.serviceId || "cleaning";
  const subServiceId = params.subServiceId || booking.subServiceId || initialBookingData.subServiceId || "cl-general";

  const category =
    SERVICE_CATEGORIES.find((c) => c.id === categoryId) || {
      id: "cleaning",
      name: booking.serviceCategory || initialBookingData.serviceCategory || "Cleaning",
      icon: "sparkles",
      accent: TEAL,
      subServices: [],
    };

  const sub =
    category.subServices?.find((s) => s.id === subServiceId) || {
      id: subServiceId,
      name: booking.subServiceName || initialBookingData.subServiceName || "Home Deep Cleaning",
      price: booking.priceLabel || initialBookingData.priceLabel || "₹600",
      duration: booking.duration || initialBookingData.duration || "5 hrs",
      description: "Complete service package",
    };

  const [copied, setCopied] = useState(false);
  const [safetyModalVisible, setSafetyModalVisible] = useState(false);
  const [billModalVisible, setBillModalVisible] = useState(false);
  const [billBusy, setBillBusy] = useState(false);
  const globalTemplate = useActiveBillTemplate();

  const bookingDateStr =
    booking.scheduledAt ||
    params.scheduledDate ||
    initialBookingData.scheduledAt ||
    (params.dayIndex !== undefined && DAYS[params.dayIndex]
      ? `${DAYS[params.dayIndex]}, Aug ${DATES[params.dayIndex]}`
      : new Date().toLocaleDateString("en-US", {
          weekday: "short", month: "short", day: "numeric", year: "numeric",
        }));

  const isInitialSnapshot = useRef(true);

  // Live Firestore subscription for real-time vendor assignment updates
  useEffect(() => {
    if (!bookingId) return;
    try {
      const unsub = onSnapshot(doc(db, "bookings", bookingId), (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setBooking((prev: any) => ({ ...prev, ...data }));

          if (isInitialSnapshot.current) {
            isInitialSnapshot.current = false;
            prevVendorIdRef.current = data.vendorId || null;
            prevStatusRef.current = data.status || null;
            return;
          }

          // Trigger Booking Confirmed notification strictly when vendor accepts
          const wasPending =
            prevStatusRef.current === "requested" ||
            (prevStatusRef.current !== null &&
              prevStatusRef.current !== "accepted" &&
              prevStatusRef.current !== "assigned");
          const isNowAccepted =
            (data.status === "accepted" || data.status === "assigned") &&
            Boolean(data.vendorId);
          const newlyAccepted = wasPending && isNowAccepted;

          if (newlyAccepted) {
            const dateStr = data.bookingDate || data.scheduledAt || bookingDateStr;
            const otpCode = data.otp || rawOtp;
            const vendorName = data.vendorName || "Service Partner";
            sendBookingConfirmation(
              sub.name || category.name,
              vendorName,
              dateStr,
              data.bookingTime,
              String(otpCode),
              bookingId
            );
          }

          if (data.vendorId) prevVendorIdRef.current = data.vendorId;
          if (data.status) prevStatusRef.current = data.status;
        }
      });
      return () => unsub();
    } catch (err) {
      console.warn("Firestore subscription error in BookingConfirmed:", err);
    }
  }, [bookingId, category.name, sub.name, bookingDateStr, rawOtp]);

  // Entrance animations
  const sealScale  = useSharedValue(0);
  const checkScale = useSharedValue(0);
  const ring1Scale = useSharedValue(0.6);
  const ring1Op    = useSharedValue(0);

  // Pulse animation for searching vendor state
  const pulseAnim = useSharedValue(1);

  useEffect(() => {
    ring1Op.value    = withTiming(1, { duration: 320 });
    ring1Scale.value = withSpring(1, { damping: 16, stiffness: 180 });

    sealScale.value  = withDelay(120, withSpring(1, { damping: 13, stiffness: 220 }));
    checkScale.value = withDelay(280, withSpring(1, { damping: 11, stiffness: 260 }));

    pulseAnim.value = withRepeat(
      withSequence(withTiming(1.08, { duration: 900 }), withTiming(1, { duration: 900 })),
      -1,
      true
    );

    const isAlreadyAccepted =
      Boolean(initialBookingData.vendorId) ||
      initialBookingData.status === "accepted" ||
      initialBookingData.status === "assigned";

    if (!isAlreadyAccepted) {
      sendBookingPlaced(sub.name || category.name, bookingId, bookingDateStr);
    }
  }, []);

  const ring1Style  = useAnimatedStyle(() => ({ transform: [{ scale: ring1Scale.value }], opacity: ring1Op.value }));
  const sealStyle   = useAnimatedStyle(() => ({ transform: [{ scale: sealScale.value }] }));
  const checkStyle  = useAnimatedStyle(() => ({ transform: [{ scale: checkScale.value }] }));
  const searchingPulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulseAnim.value }] }));

  const copyBookingId = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const [copiedRef, setCopiedRef] = useState(false);
  const [repeatReminderScheduled, setRepeatReminderScheduled] = useState(false);

  const refCode = "URBAN-" + bookingId.slice(-6).toUpperCase();

  // Automatic match for appliances that require periodic repeat cleaning
  const matchedAppliance = APPLIANCE_REPEAT_INTERVALS.find(
    (a) =>
      sub.name.toLowerCase().includes(a.id) ||
      sub.name.toLowerCase().includes(a.name.toLowerCase()) ||
      category.name.toLowerCase().includes(a.id) ||
      (a.id === "chimney" && (sub.name.toLowerCase().includes("chimney") || sub.name.toLowerCase().includes("kitchen"))) ||
      (a.id === "refrigerator" && (sub.name.toLowerCase().includes("fridge") || sub.name.toLowerCase().includes("refrigerator"))) ||
      (a.id === "ac" && (sub.name.toLowerCase().includes("ac") || sub.name.toLowerCase().includes("air conditioner")))
  );

  useEffect(() => {
    if (matchedAppliance && booking?.status !== "cancelled") {
      scheduleApplianceRepeatReminder(matchedAppliance.id, sub.name);
      setRepeatReminderScheduled(true);
    }
  }, [matchedAppliance?.id, booking?.status]);

  const handleShareReferral = async () => {
    try {
      await Share.share({
        title: "₹100 Off on Urban Helpers",
        message: `Hey! I just booked ${sub.name} on Urban Helpers. Use my exclusive referral code *${refCode}* to get ₹100 OFF on your first booking!\n\nDownload the app: https://urbanhelpers.app/download`,
      });
    } catch (e) {
      Alert.alert("Referral Code", `Share this code with your friends: ${refCode}`);
    }
  };

  const handleCopyReferral = () => {
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2500);
  };

  const accent  = category.accent || TEAL;
  const shortId = `#${bookingId.slice(-8).toUpperCase()}`;
  const otpDigits = String(rawOtp).slice(0, 4).split("");

  const bgStyle = { backgroundColor: isDark ? "#081826" : "#F4F6F9" };
  const cardBgStyle = {
    backgroundColor: isDark ? "#0D2135" : "#FFFFFF",
    borderColor: isDark ? "rgba(0,188,212,0.18)" : "#E2E8F0",
  };
  const textPrimary = { color: isDark ? "#FFFFFF" : "#0F172A" };
  const textSecondary = { color: isDark ? "#94A3B8" : "#64748B" };

  const isCancelled = booking?.status === "cancelled";
  const isVendorAssigned = !isCancelled && (Boolean(booking?.vendorId) || booking?.status === "accepted" || booking?.status === "assigned");
  const vendorName = booking?.vendorName || "Assigned Partner";
  const vendorRating = booking?.vendorRating || "4.9";
  const vendorImage = booking?.vendorImage;
  const vendorPhone = booking?.vendorPhone;

  const normalizedBooking = {
    id: bookingId,
    ...initialBookingData,
    ...booking,
    serviceCategory: category.name,
    subServiceName: sub.name,
    scheduledAt: bookingDateStr,
    price: Number(booking?.price ?? initialBookingData?.price ?? String(sub.price || "599").replace(/[^\d.]/g, "")) || 599,
  };
  const { template: activeBillTemplate, isFrozen: isBillFrozen } = resolveEffectiveBookingTemplate(
    normalizedBooking,
    globalTemplate
  );
  const resolvedConfBill = resolveCustomerBillData(normalizedBooking, activeBillTemplate, {
    customerName: booking?.customerName || auth.currentUser?.displayName || "Customer",
    customerPhone: booking?.customerPhone || auth.currentUser?.phoneNumber || "",
    formattedDate: bookingDateStr,
  });
  const confBillCalc = computeCustomerBillTotals(resolvedConfBill, activeBillTemplate);
  const billAccent = /^#[0-9A-Fa-f]{6}$/.test(activeBillTemplate.primaryColor || "")
    ? activeBillTemplate.primaryColor
    : "#059669";

  return (
    <View style={[s.root, bgStyle]}>
      {/* Top Header */}
      <View style={[s.header, { backgroundColor: isDark ? "#081826" : "#FFFFFF", borderBottomColor: isDark ? "rgba(255,255,255,0.06)" : "#E2E8F0" }]}>
        <Pressable
          onPress={() => navigation.navigate("HomeDashboard")}
          style={[s.headerBtn, { backgroundColor: isDark ? "rgba(255,255,255,0.1)" : "#F1F5F9" }]}
          accessibilityLabel="Back to Home"
        >
          <Ionicons name="arrow-back" size={22} color={isDark ? "#fff" : "#0f172a"} />
        </Pressable>
        <Text style={[s.headerTitle, textPrimary, isCancelled && { color: "#ef4444" }]}>
          {isCancelled ? "Booking Cancelled" : isVendorAssigned ? "Booking Confirmed" : "Booking Placed"}
        </Text>
        <View style={s.headerRightPlaceholder} />
      </View>

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Big Seal (Success or Cancelled) */}
        <Animated.View entering={FadeIn.duration(400)} style={s.sealWrapper}>
          <Animated.View style={[s.ringOuter, ring1Style, isCancelled && { borderColor: "rgba(239,68,68,0.25)" }]} />
          <Animated.View style={[s.sealCircle, sealStyle]}>
            <LinearGradient
              colors={isCancelled ? ["#ef4444", "#b91c1c"] : ["#22c55e", "#16a34a"]}
              style={s.sealInner}
            >
              <Animated.View style={checkStyle}>
                <Ionicons name={isCancelled ? "close-sharp" : "checkmark-sharp"} size={38} color="#fff" />
              </Animated.View>
            </LinearGradient>
          </Animated.View>
        </Animated.View>

        {/* 2. Heading Texts */}
        <Animated.View entering={FadeInDown.delay(100).duration(400)} style={s.headingBlock}>
          <Text style={[s.title, textPrimary, isCancelled && { color: "#ef4444" }]}>
            {isCancelled ? "Booking Cancelled" : isVendorAssigned ? "Booking Confirmed!" : "Booking Placed!"}
          </Text>
          <Text style={[s.subtitle, textSecondary]}>
            {isCancelled
              ? (booking?.cancellationReason || "This booking was cancelled by administrator.")
              : isVendorAssigned
              ? "Your service partner has accepted and will arrive on time."
              : "Your booking has been placed. Waiting for partner confirmation."}
          </Text>
        </Animated.View>

        {/* 3. Hero Promo Card / Banner */}
        <Animated.View entering={FadeInDown.delay(180).duration(400)} style={s.bannerCard}>
          <Image
            source={require("../../../assets/booking_confirmed_banner.png")}
            style={s.bannerImage}
            resizeMode="cover"
          />
        </Animated.View>

        {/* 4. Booking Pass Summary Card */}
        <Animated.View entering={FadeInDown.delay(260).duration(400)} style={[s.passCard, cardBgStyle]}>
          {/* Header Row */}
          <View style={s.passHeader}>
            <View style={s.passTag}>
              <Ionicons name="sparkles" size={13} color={TEAL} />
              <Text style={s.passTagText}>SERVICE DETAILS</Text>
            </View>
            <Text style={[s.passPrice, textPrimary]}>{sub.price}</Text>
          </View>

          {/* Service Info */}
          <View style={s.serviceRow}>
            <View style={[s.serviceIconBox, { backgroundColor: accent + "25" }]}>
              <Ionicons name={category.icon as any || "sparkles"} size={26} color={accent} />
            </View>
            <View style={s.serviceDetails}>
              <Text style={[s.serviceName, textPrimary]}>{sub.name}</Text>
              <Text style={[s.serviceCat, textSecondary]}>{category.name}</Text>
            </View>
          </View>

          {/* Perforated Line */}
          <View style={s.perfContainer}>
            <View style={[s.perfNib, s.perfNibLeft, { backgroundColor: isDark ? "#081826" : "#F4F6F9" }]} />
            <View style={s.perfDash} />
            <View style={[s.perfNib, s.perfNibRight, { backgroundColor: isDark ? "#081826" : "#F4F6F9" }]} />
          </View>

          {/* Date, Time & Duration Grid */}
          <View style={s.metaGrid}>
            <View style={s.metaCol}>
              <View style={s.metaIconLabel}>
                <Ionicons name="calendar-outline" size={14} color={TEAL} />
                <Text style={s.metaLabel}>SCHEDULED DATE</Text>
              </View>
              <Text style={[s.metaVal, textPrimary]}>{bookingDateStr}</Text>
            </View>
            <View style={s.metaDivider} />
            <View style={s.metaCol}>
              <View style={s.metaIconLabel}>
                <Ionicons name="time-outline" size={14} color="#f59e0b" />
                <Text style={s.metaLabel}>DURATION</Text>
              </View>
              <Text style={[s.metaVal, textPrimary]}>{sub.duration}</Text>
            </View>
          </View>

          {/* OTP Section (4 digits) or Cancelled Notice */}
          {isCancelled ? (
            <View style={[s.otpSection, { backgroundColor: isDark ? "rgba(239,68,68,0.08)" : "#FEF2F2", borderColor: isDark ? "rgba(239,68,68,0.25)" : "#FECACA" }]}>
              <View style={s.otpHeader}>
                <Ionicons name="ban" size={14} color="#ef4444" />
                <Text style={[s.otpHeading, { color: "#ef4444" }]}>SERVICE CANCELLED</Text>
              </View>
              <Text style={[s.otpNotice, { color: isDark ? "#F87171" : "#B91C1C", marginTop: 4 }]}>
                {booking?.cancellationReason || "This booking was cancelled. No technician will arrive, and OTP verification is deactivated."}
              </Text>
            </View>
          ) : (
            <View style={[s.otpSection, { backgroundColor: isDark ? "rgba(0,188,212,0.08)" : "#F0FDFA", borderColor: isDark ? "rgba(0,188,212,0.25)" : "#99F6E4" }]}>
              <View style={s.otpHeader}>
                <Ionicons name="shield-checkmark" size={14} color={TEAL} />
                <Text style={s.otpHeading}>START-SERVICE OTP</Text>
              </View>
              <View style={s.otpDigitsRow}>
                {otpDigits.map((digit, i) => (
                  <View key={i} style={[s.otpDigitBox, { backgroundColor: isDark ? "rgba(0,188,212,0.15)" : "#CCFBF1", borderColor: isDark ? "rgba(0,188,212,0.35)" : "#5EEAD4" }]}>
                    <Text style={[s.otpDigit, { color: isDark ? "#fff" : "#0F766E" }]}>{digit}</Text>
                  </View>
                ))}
              </View>
              <Text style={[s.otpNotice, textSecondary]}>
                Share this 4-digit code with the technician only when they arrive at your location.
              </Text>
            </View>
          )}

          {/* Booking ID & Copy Button */}
          <View style={s.bookingIdRow}>
            <View>
              <Text style={s.bookingIdTitle}>BOOKING ID</Text>
              <Text style={[s.bookingIdVal, textPrimary]}>{shortId}</Text>
            </View>
            <Pressable
              onPress={copyBookingId}
              style={({ pressed }) => [s.copyBtn, { backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "#F1F5F9", borderColor: isDark ? "rgba(255,255,255,0.1)" : "#E2E8F0", opacity: pressed ? 0.7 : 1 }]}
            >
              <Ionicons
                name={copied ? "checkmark-circle" : "copy-outline"}
                size={16}
                color={copied ? "#22c55e" : TEAL}
              />
              <Text style={[s.copyBtnText, copied && { color: "#22c55e" }]}>
                {copied ? "Copied" : "Copy"}
              </Text>
            </Pressable>
          </View>

          {/* Payment Status Badge */}
          <View
            style={[
              s.paymentPillCard,
              {
                backgroundColor: isDark ? "rgba(16,185,129,0.12)" : "#ECFDF5",
                borderColor: isDark ? "rgba(16,185,129,0.25)" : "#A7F3D0",
              },
            ]}
          >
            <View style={s.paymentPillLeft}>
              <Ionicons name="checkmark-circle" size={18} color="#10B981" />
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text
                  style={[
                    s.paymentPillTitle,
                    { color: isDark ? "#A7F3D0" : "#065F46" },
                  ]}
                >
                  Payment Verified: {booking.priceLabel || (booking.price ? `₹${booking.price}` : sub.price)}
                </Text>
                <Text
                  style={[
                    s.paymentPillSub,
                    { color: isDark ? "#6EE7B7" : "#047857" },
                  ]}
                  numberOfLines={1}
                >
                  {booking.paymentId ? `ID: ${booking.paymentId}` : "Prepaid & Escrow Secured"} • 100% Refundable
                </Text>
              </View>
            </View>
            <View style={s.paidBadge}>
              <Text style={s.paidBadgeText}>PAID</Text>
            </View>
          </View>

          {/* Payment Confirmation Invoice Strip (synced with Global Bill Template) */}
          <View
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: isDark ? "rgba(255,255,255,0.08)" : "#E2E8F0",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <View style={{ flex: 1, minWidth: 140 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: isDark ? "#94A3B8" : "#64748B", textTransform: "uppercase" }}>
                {activeBillTemplate.companyName} • {resolvedConfBill.invoiceNumber}
              </Text>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: billAccent, marginTop: 1 }}>
                {activeBillTemplate.invoiceTitle} (v{activeBillTemplate.templateVersion || 1})
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Pressable
                onPress={() => setBillModalVisible(true)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                  backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "#F1F5F9",
                }}
              >
                <Ionicons name="document-text-outline" size={14} color={billAccent} />
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: billAccent }}>Bill</Text>
              </Pressable>
              <Pressable
                disabled={billBusy}
                onPress={async () => {
                  try {
                    setBillBusy(true);
                    await generateAndShareInvoicePdf({
                      booking: normalizedBooking,
                      template: activeBillTemplate,
                      billData: resolvedConfBill,
                      calc: confBillCalc,
                      freezeIfNeeded: true,
                    });
                  } catch (err: any) {
                    Alert.alert("Invoice PDF Error", err?.message || "Could not generate PDF.");
                  } finally {
                    setBillBusy(false);
                  }
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                  backgroundColor: billAccent,
                }}
              >
                <Ionicons name="download-outline" size={14} color="#FFFFFF" />
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" }}>PDF</Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>

        {/* 5. Assigned Professional Preview Card (Dynamic: Cancelled vs Assigned vs Finding) */}
        {isCancelled ? (
          <Animated.View entering={FadeInDown.delay(340).duration(400)} style={[s.proCard, cardBgStyle, { borderColor: "#ef4444", borderWidth: 1 }]}>
            <View style={[s.proAvatar, s.proAvatarFallback, { backgroundColor: "rgba(239, 68, 68, 0.15)" }]}>
              <Ionicons name="ban" size={26} color="#ef4444" />
            </View>
            <View style={s.proInfo}>
              <Text style={[s.proName, { color: "#ef4444" }]}>Booking Cancelled</Text>
              <Text style={[s.proSkill, textSecondary]}>
                {booking?.cancellationReason || "This service request was cancelled by administrator."}
              </Text>
              <View style={s.proVerifiedRow}>
                <Ionicons name="shield-checkmark-outline" size={13} color="#64748B" />
                <Text style={s.proVerifiedText}>Refund processing active (if pre-paid)</Text>
              </View>
            </View>
          </Animated.View>
        ) : isVendorAssigned ? (
          <Animated.View entering={FadeInDown.delay(340).duration(400)} style={[s.proCard, cardBgStyle]}>
            <View style={s.proAvatarContainer}>
              {vendorImage ? (
                <Image
                  source={{ uri: vendorImage }}
                  style={s.proAvatar}
                  resizeMode="cover"
                />
              ) : (
                <View style={[s.proAvatar, s.proAvatarFallback, { backgroundColor: TEAL + "20" }]}>
                  <Ionicons name="person" size={26} color={TEAL} />
                </View>
              )}
              <View style={s.proBadgeCheck}>
                <Ionicons name="checkmark-circle" size={18} color="#22c55e" />
              </View>
            </View>
            <View style={s.proInfo}>
              <View style={s.proNameRow}>
                <Text style={[s.proName, textPrimary]} numberOfLines={1}>{vendorName}</Text>
                <View style={s.ratingBadge}>
                  <Ionicons name="star" size={12} color="#f59e0b" />
                  <Text style={s.ratingText}>{vendorRating}</Text>
                </View>
              </View>
              <Text style={[s.proSkill, textSecondary]}>Senior {category.name} Partner</Text>
              <View style={s.proVerifiedRow}>
                <Ionicons name="shield-checkmark-outline" size={13} color="#22c55e" />
                <Text style={s.proVerifiedText}>Verified & Background Checked</Text>
              </View>
            </View>
            {vendorPhone ? (
              <Pressable
                onPress={() => Linking.openURL(`tel:${vendorPhone}`)}
                style={s.proCallBtn}
              >
                <Ionicons name="call" size={18} color="#0D9488" />
              </Pressable>
            ) : null}
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown.delay(340).duration(400)} style={[s.findingProCard, cardBgStyle]}>
            <Animated.View style={[s.findingIconBox, searchingPulseStyle]}>
              <Ionicons name="search" size={22} color={TEAL} />
            </Animated.View>
            <View style={s.findingInfo}>
              <View style={s.findingBadgeRow}>
                <Text style={s.findingBadgeText}>ASSIGNING PROFESSIONAL</Text>
                <ActivityIndicator size="small" color={TEAL} />
              </View>
              <Text style={[s.findingTitle, textPrimary]}>Finding nearest verified expert</Text>
              <Text style={[s.findingSub, textSecondary]}>
                We are allocating the top-rated specialist in your area. You will be notified instantly!
              </Text>
            </View>
          </Animated.View>
        )}

        {/* 6. Safe Hands Guarantee & Audio Recording Awareness Card */}
        {!isCancelled && (
          <Animated.View entering={FadeInDown.delay(380).duration(400)}>
            <Pressable
              style={[
                s.safeHandsCard,
                {
                  backgroundColor: isDark ? "rgba(16,185,129,0.08)" : "#F0FDF4",
                  borderColor: isDark ? "rgba(16,185,129,0.25)" : "#BBF7D0",
                },
              ]}
              onPress={() => setSafetyModalVisible(true)}
            >
              <View style={s.safeHandsTopRow}>
                <View style={s.safeHandsIconBox}>
                  <Ionicons name="shield-checkmark" size={22} color="#059669" />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <Text style={[s.safeHandsTitle, { color: isDark ? "#ECFDF5" : "#065F46" }]}>
                      Safe Hands Guarantee
                    </Text>
                    <View style={s.audioBadge}>
                      <Ionicons name="mic" size={11} color="#E11D48" />
                      <Text style={s.audioBadgeText}>Audio Monitored</Text>
                    </View>
                  </View>
                  <Text style={[s.safeHandsSub, { color: isDark ? "#A7F3D0" : "#047857" }]}>
                    When your specialist arrives, background audio monitoring activates to ensure polite conduct, transparent pricing & verified service quality.
                  </Text>
                </View>
              </View>

              <View style={s.safeHandsBottomRow}>
                <Text style={s.safeHandsLearnText}>Tap to learn how audio monitoring keeps you safe</Text>
                <Ionicons name="chevron-forward" size={13} color="#059669" />
              </View>
            </Pressable>
          </Animated.View>
        )}

        {/* 6.2 Referral Booking & Cross-Sell Privilege Card */}
        {!isCancelled && (
          <Animated.View entering={FadeInDown.delay(460).duration(400)} style={[s.referralCard, cardBgStyle]}>
            <LinearGradient
              colors={isDark ? ["#064e3b", "#022c22"] : ["#ECFDF5", "#D1FAE5"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={s.referralGradient}
            >
              <View style={s.referralTopRow}>
                <View style={s.referralIconBox}>
                  <Ionicons name="gift" size={24} color="#059669" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[s.referralTitle, { color: isDark ? "#A7F3D0" : "#065F46" }]}>
                    Refer a Friend & Earn ₹100
                  </Text>
                  <Text style={[s.referralSub, { color: isDark ? "#6EE7B7" : "#047857" }]}>
                    Give friends ₹100 off on their first service. You earn ₹100 Urban Coins when they book!
                  </Text>
                </View>
              </View>

              {/* Referral Code Box */}
              <View style={s.refCodeRow}>
                <View style={s.refCodeBox}>
                  <Text style={s.refCodeLabel}>YOUR REFERRAL CODE</Text>
                  <Text style={s.refCodeText} numberOfLines={1}>{refCode}</Text>
                </View>
                <View style={s.refBtnsRow}>
                  <Pressable
                    onPress={handleCopyReferral}
                    style={[s.refCopyBtn, copiedRef && s.refCopyBtnActive]}
                  >
                    <Ionicons
                      name={copiedRef ? "checkmark-done" : "copy-outline"}
                      size={15}
                      color="#FFFFFF"
                    />
                    <Text style={s.refCopyBtnText}>{copiedRef ? "Copied!" : "Copy"}</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleShareReferral}
                    style={s.refShareBtn}
                  >
                    <Ionicons name="share-social" size={15} color="#FFFFFF" />
                    <Text style={s.refShareBtnText}>Share</Text>
                  </Pressable>
                </View>
              </View>

              {/* Cross-Sell Popular Companion Services */}
              <View style={s.crossSellSection}>
                <View style={s.crossSellHeader}>
                  <Ionicons name="sparkles" size={14} color="#D97706" />
                  <Text style={[s.crossSellHeaderText, { color: isDark ? "#FCD34D" : "#92400E" }]}>
                    Frequently Booked Together (₹100 Referral Applied)
                  </Text>
                </View>

                <View style={s.crossSellList}>
                  {[
                    {
                      name: "Kitchen Chimney Degreasing",
                      desc: "Heavy grease suction wash • Every 60d",
                      price: "₹499",
                      icon: "flame-outline",
                    },
                    {
                      name: "Refrigerator Coil Sanitization",
                      desc: "Deep bacterial clean & coil wash • Every 90d",
                      price: "₹399",
                      icon: "snow-outline",
                    },
                    {
                      name: "AC Jet Pump Deep Cleaning",
                      desc: "Jet foam filter & coil wash • Every 90d",
                      price: "₹599",
                      icon: "thermometer-outline",
                    },
                  ].map((item, idx) => (
                    <View key={idx} style={[s.crossSellItem, { backgroundColor: isDark ? "rgba(0,0,0,0.35)" : "#FFFFFF" }]}>
                      <View style={s.crossSellIconWrap}>
                        <Ionicons name={item.icon as any} size={18} color="#059669" />
                      </View>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={[s.crossSellItemName, textPrimary]} numberOfLines={2}>{item.name}</Text>
                        <Text style={[s.crossSellItemDesc, textSecondary]} numberOfLines={1}>
                          {item.desc}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => navigation.navigate("ServicesDashboard")}
                        style={s.crossSellAddBtn}
                      >
                        <Text style={s.crossSellPrice}>{item.price}</Text>
                        <Text style={s.crossSellBookText}>+ Book</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            </LinearGradient>
          </Animated.View>
        )}

        {/* 7. Action Buttons */}
        <Animated.View entering={FadeInDown.delay(500).duration(400)} style={s.actionBlock}>
          <Pressable
            style={({ pressed }) => [s.primaryBtn, { opacity: pressed ? 0.88 : 1 }]}
            onPress={() => {
              if (isCancelled) {
                navigation.navigate("ServicesDashboard");
              } else {
                navigation.navigate("LiveTracking", {
                  bookingId,
                  categoryId: category.id,
                  subServiceId: sub.id,
                });
              }
            }}
          >
            <LinearGradient
              colors={isCancelled ? ["#0284C7", "#0369A1"] : [TEAL, TEAL_D]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={s.primaryGradient}
            >
              <Ionicons name={isCancelled ? "grid-outline" : "navigate-circle-outline"} size={22} color="#fff" />
              <Text style={s.primaryBtnText}>{isCancelled ? "Explore Other Services" : "View Booking Details"}</Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </LinearGradient>
          </Pressable>

          <Pressable
            style={({ pressed }) => [s.secondaryBtn, { backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "#F1F5F9", borderColor: isDark ? "rgba(255,255,255,0.1)" : "#CBD5E1", opacity: pressed ? 0.75 : 1 }]}
            onPress={() => navigation.navigate("HomeDashboard")}
          >
            <Ionicons name="home-outline" size={18} color={isDark ? "#94a3b8" : "#475569"} />
            <Text style={[s.secondaryBtnText, { color: isDark ? "#94a3b8" : "#475569" }]}>Back to Home</Text>
          </Pressable>
        </Animated.View>

        <View style={{ height: 30 }} />
      </ScrollView>

      <VoiceRecorderAwarenessModal
        visible={safetyModalVisible}
        onClose={() => setSafetyModalVisible(false)}
        serviceName={sub.name}
        vendorName={vendorName}
        bookingId={bookingId}
      />

      {/* Payment Confirmation Invoice Modal */}
      <Modal
        visible={billModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBillModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 18 }}>
          <View style={{ backgroundColor: "#FFFFFF", borderRadius: 20, padding: 18, borderTopWidth: 4, borderTopColor: billAccent, maxHeight: "88%" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", borderBottomWidth: 1, borderBottomColor: "#E2E8F0", paddingBottom: 10, marginBottom: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, paddingRight: 8 }}>
                {activeBillTemplate.sections.showLogo &&
                activeBillTemplate.logoUrl &&
                (activeBillTemplate.logoUrl.startsWith("http") || activeBillTemplate.logoUrl.startsWith("data:image/")) ? (
                  <Image source={{ uri: activeBillTemplate.logoUrl }} style={{ width: 38, height: 38, borderRadius: 8 }} resizeMode="contain" />
                ) : null}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "900", color: activeBillTemplate.secondaryColor || "#0F172A" }}>
                    {activeBillTemplate.companyName}
                  </Text>
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: billAccent }}>
                    {activeBillTemplate.invoiceTitle} • {resolvedConfBill.invoiceNumber}
                  </Text>
                  <Text style={{ fontSize: 10, color: "#64748B", marginTop: 1 }}>
                    {isBillFrozen
                      ? `Issued Snapshot (v${activeBillTemplate.templateVersion || 1})`
                      : `Global Template (v${activeBillTemplate.templateVersion || 1})`}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setBillModalVisible(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={22} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ backgroundColor: "#F8FAFC", padding: 10, borderRadius: 10, gap: 3, marginBottom: 12 }}>
                {activeBillTemplate.sections.showBillHeader && activeBillTemplate.billHeaderText ? (
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: billAccent }}>{activeBillTemplate.billHeaderText}</Text>
                ) : null}
                <Text style={{ fontSize: 12, color: "#334155" }}><Text style={{ fontWeight: "700" }}>Customer: </Text>{resolvedConfBill.customerName}</Text>
                <Text style={{ fontSize: 12, color: "#334155" }}><Text style={{ fontWeight: "700" }}>Service: </Text>{resolvedConfBill.serviceName}</Text>
                <Text style={{ fontSize: 12, color: "#334155" }}><Text style={{ fontWeight: "700" }}>Date: </Text>{resolvedConfBill.invoiceDate}</Text>
                <Text style={{ fontSize: 12, color: "#334155" }}><Text style={{ fontWeight: "700" }}>Payment: </Text>{resolvedConfBill.paymentStatus} ({resolvedConfBill.paymentMethod})</Text>
                {activeBillTemplate.sections.showTaxDetails && activeBillTemplate.gstNumber ? (
                  <Text style={{ fontSize: 11, color: "#64748B" }}>GSTIN: {activeBillTemplate.gstNumber}</Text>
                ) : null}
              </View>

              <View style={{ borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 10, overflow: "hidden", marginBottom: 12 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", backgroundColor: activeBillTemplate.secondaryColor || "#0F172A", paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>Item</Text>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>Amount</Text>
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ fontSize: 12, color: "#334155", flex: 1 }}>
                    {resolvedConfBill.serviceName} ({confBillCalc.qty} {resolvedConfBill.unitLabel})
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>₹{confBillCalc.lineTotal.toFixed(2)}</Text>
                </View>
                {activeBillTemplate.sections.showPlatformFee && confBillCalc.platformFee > 0 && (
                  <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#F1F5F9" }}>
                    <Text style={{ fontSize: 12, color: "#334155" }}>Platform &amp; Safety Fee</Text>
                    <Text style={{ fontSize: 12, fontWeight: "600", color: "#0F172A" }}>₹{confBillCalc.platformFee.toFixed(2)}</Text>
                  </View>
                )}
                {activeBillTemplate.sections.showTaxDetails && confBillCalc.taxRate > 0 && (
                  <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#F1F5F9" }}>
                    <Text style={{ fontSize: 12, color: "#334155" }}>{activeBillTemplate.taxLabel} ({confBillCalc.taxRate}%)</Text>
                    <Text style={{ fontSize: 12, fontWeight: "600", color: "#0F172A" }}>₹{confBillCalc.taxAmount.toFixed(2)}</Text>
                  </View>
                )}
                {activeBillTemplate.sections.showDiscountRow && confBillCalc.discount > 0 && (
                  <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#F1F5F9" }}>
                    <Text style={{ fontSize: 12, color: billAccent }}>Discount</Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: billAccent }}>-₹{confBillCalc.discount.toFixed(2)}</Text>
                  </View>
                )}
                <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#F8FAFC", borderTopWidth: 1.5, borderTopColor: "#CBD5E1" }}>
                  <Text style={{ fontSize: 13, fontWeight: "800", color: "#0F172A" }}>Grand Total</Text>
                  <Text style={{ fontSize: 14, fontWeight: "900", color: billAccent }}>₹{confBillCalc.grandTotal.toFixed(2)}</Text>
                </View>
              </View>

              {activeBillTemplate.sections.showFooter && activeBillTemplate.billFooterText ? (
                <Text style={{ fontSize: 10, color: "#64748B", textAlign: "center", marginBottom: 10 }}>
                  {activeBillTemplate.billFooterText}
                </Text>
              ) : null}
            </ScrollView>

            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
              <Pressable
                disabled={billBusy}
                onPress={async () => {
                  try {
                    setBillBusy(true);
                    await generateAndShareInvoicePdf({
                      booking: normalizedBooking,
                      template: activeBillTemplate,
                      billData: resolvedConfBill,
                      calc: confBillCalc,
                      freezeIfNeeded: true,
                    });
                  } catch (err: any) {
                    Alert.alert("PDF Error", err?.message || "Could not generate PDF.");
                  } finally {
                    setBillBusy(false);
                  }
                }}
                style={{ flex: 1, backgroundColor: billAccent, paddingVertical: 11, borderRadius: 10, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6 }}
              >
                <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 13 }}>Download PDF</Text>
              </Pressable>
              <Pressable
                disabled={billBusy}
                onPress={async () => {
                  try {
                    setBillBusy(true);
                    await printCustomerInvoiceDocument({
                      booking: normalizedBooking,
                      template: activeBillTemplate,
                      billData: resolvedConfBill,
                      calc: confBillCalc,
                      freezeIfNeeded: true,
                    });
                  } catch (err: any) {
                    Alert.alert("Print Error", err?.message || "Could not open print.");
                  } finally {
                    setBillBusy(false);
                  }
                }}
                style={{ backgroundColor: activeBillTemplate.secondaryColor || "#0F172A", paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10, flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Ionicons name="print-outline" size={16} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 13 }}>Print</Text>
              </Pressable>
              <Pressable
                onPress={() => shareInvoiceTextReceipt(resolvedConfBill, confBillCalc, activeBillTemplate).catch(() => {})}
                style={{ backgroundColor: "#E2E8F0", paddingHorizontal: 12, paddingVertical: 11, borderRadius: 10, justifyContent: "center", alignItems: "center" }}
              >
                <Ionicons name="share-social-outline" size={17} color="#0F172A" />
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  safeHandsCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  safeHandsTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  safeHandsIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#059669",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  safeHandsTitle: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  audioBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFF1F2",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#FECDD3",
  },
  audioBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#E11D48",
  },
  safeHandsSub: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  safeHandsBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(5,150,105,0.15)",
  },
  safeHandsLearnText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#059669",
  },
  root: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 54 : 44,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  headerRightPlaceholder: {
    width: 40,
  },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 40,
  },

  // Seal Checkmark
  sealWrapper: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 14,
    height: 100,
  },
  ringOuter: {
    position: "absolute",
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 2,
    borderColor: "rgba(34, 197, 94, 0.25)",
  },
  sealCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    overflow: "hidden",
    elevation: 12,
    shadowColor: "#22c55e",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
  },
  sealInner: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },

  // Headings
  headingBlock: {
    alignItems: "center",
    marginBottom: 18,
    paddingHorizontal: 12,
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },

  // Hero Promo Banner
  bannerCard: {
    width: "100%",
    height: 140,
    borderRadius: 20,
    overflow: "hidden",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "rgba(0,188,212,0.2)",
    elevation: 6,
  },
  bannerImage: {
    width: "100%",
    height: "100%",
  },

  // Pass Card
  passCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    marginBottom: 16,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
  },
  passHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  passTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,188,212,0.12)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  passTagText: {
    fontSize: 10,
    fontWeight: "800",
    color: TEAL,
    letterSpacing: 1.2,
  },
  passPrice: {
    fontSize: 20,
    fontWeight: "800",
  },
  serviceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },
  serviceIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  serviceDetails: {
    flex: 1,
  },
  serviceName: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 2,
  },
  serviceCat: {
    fontSize: 12,
  },

  // Perforation
  perfContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 4,
    marginHorizontal: -18,
    position: "relative",
  },
  perfNib: {
    width: 18,
    height: 18,
    borderRadius: 9,
    position: "absolute",
    zIndex: 2,
  },
  perfNibLeft: { left: -9 },
  perfNibRight: { right: -9 },
  perfDash: {
    flex: 1,
    height: 1,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(148, 163, 184, 0.3)",
    marginHorizontal: 16,
  },

  // Meta Grid
  metaGrid: {
    flexDirection: "row",
    paddingVertical: 14,
  },
  metaCol: {
    flex: 1,
  },
  metaIconLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 4,
  },
  metaLabel: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#64748b",
    letterSpacing: 1.1,
  },
  metaVal: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  metaDivider: {
    width: 1,
    backgroundColor: "rgba(148, 163, 184, 0.2)",
    marginHorizontal: 14,
  },

  // OTP
  otpSection: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
    marginVertical: 10,
  },
  otpHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  otpHeading: {
    fontSize: 10,
    fontWeight: "800",
    color: TEAL,
    letterSpacing: 1.5,
  },
  otpDigitsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 8,
  },
  otpDigitBox: {
    width: 44,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  otpDigit: {
    fontSize: 24,
    fontWeight: "800",
  },
  otpNotice: {
    fontSize: 11,
    textAlign: "center",
    lineHeight: 16,
    marginTop: 2,
  },

  // Booking ID
  bookingIdRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
  },
  bookingIdTitle: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748b",
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  bookingIdVal: {
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: TEAL,
  },
  paymentPillCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 14,
  },
  paymentPillLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  paymentPillTitle: {
    fontSize: 13,
    fontWeight: "800",
  },
  paymentPillSub: {
    fontSize: 11,
    marginTop: 1,
    fontWeight: "500",
  },
  paidBadge: {
    backgroundColor: "#10B981",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginLeft: 8,
  },
  paidBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.8,
  },

  // Assigned Pro Card
  proCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    marginBottom: 16,
    gap: 14,
  },
  proAvatarContainer: {
    position: "relative",
  },
  proAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: TEAL,
  },
  proAvatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  proBadgeCheck: {
    position: "absolute",
    bottom: -2,
    right: -2,
    borderRadius: 9,
  },
  proInfo: {
    flex: 1,
  },
  proNameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  proName: {
    fontSize: 16,
    fontWeight: "700",
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(245,158,11,0.15)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#f59e0b",
  },
  proSkill: {
    fontSize: 12,
    marginBottom: 4,
  },
  proVerifiedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  proVerifiedText: {
    fontSize: 11,
    color: "#22c55e",
    fontWeight: "600",
  },
  proCallBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,188,212,0.12)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(0,188,212,0.25)",
  },

  // Finding Professional Card
  findingProCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
    gap: 14,
  },
  findingIconBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "rgba(0,188,212,0.14)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(0,188,212,0.35)",
  },
  findingInfo: {
    flex: 1,
  },
  findingBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  findingBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: TEAL,
    letterSpacing: 1.2,
  },
  findingTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 3,
  },
  findingSub: {
    fontSize: 11.5,
    lineHeight: 16,
  },



  // Referral Card
  referralCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 20,
    elevation: 4,
  },
  referralGradient: {
    padding: 16,
  },
  referralTopRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  referralIconBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  referralTitle: {
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 2,
  },
  referralSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  refCodeRow: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: "#A7F3D0",
    marginBottom: 16,
  },
  refCodeBox: {
    marginBottom: 10,
  },
  refCodeLabel: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#059669",
    letterSpacing: 0.8,
  },
  refCodeText: {
    fontSize: 16.5,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: 1.4,
    marginTop: 2,
  },
  refBtnsRow: {
    flexDirection: "row",
    gap: 8,
  },
  refCopyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#0D9488",
    paddingVertical: 9,
    borderRadius: 10,
  },
  refCopyBtnActive: {
    backgroundColor: "#059669",
  },
  refCopyBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  refShareBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#0F766E",
    paddingVertical: 9,
    borderRadius: 10,
  },
  refShareBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },

  // Cross Sell Section
  crossSellSection: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(5, 150, 105, 0.2)",
  },
  crossSellHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  crossSellHeaderText: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  crossSellList: {
    gap: 8,
  },
  crossSellItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
  },
  crossSellIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(5, 150, 105, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  crossSellItemName: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  crossSellItemDesc: {
    fontSize: 11,
    marginTop: 1,
  },
  crossSellAddBtn: {
    alignItems: "flex-end",
    backgroundColor: "#059669",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 6,
  },
  crossSellPrice: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  crossSellBookText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#D1FAE5",
  },

  // Actions
  actionBlock: {
    gap: 10,
  },
  primaryBtn: {
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  primaryGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 10,
  },
  primaryBtnText: {
    flex: 1,
    textAlign: "center",
    fontSize: 15,
    fontWeight: "700",
    color: "#fff",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
