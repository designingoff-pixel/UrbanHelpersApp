import React, { useState, useEffect } from "react";
import {
  ScrollView,
  Text,
  View,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Share,
  Alert,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import Animated, { FadeInDown } from "react-native-reanimated";
import { doc, onSnapshot, getDoc } from "firebase/firestore";
import { getStorage, ref, getDownloadURL } from "firebase/storage";
import { auth, db } from "@/services/firebase";
import {
  computeCustomerBillTotals,
  freezeInvoiceOnBooking,
  generateAndShareInvoicePdf,
  numberToWordsINR,
  printCustomerInvoiceDocument,
  resolveBillLogoUrl,
  resolveCustomerBillData,
  resolveEffectiveBookingTemplate,
  shareInvoiceTextReceipt,
  useActiveBillTemplateState,
} from "@/services/billTemplateService";
import { RootStackParamList } from "@/navigation/types";
import { colors } from "@/theme/colors";

type Props = NativeStackScreenProps<RootStackParamList, "ServiceCompleted">;

export default function ServiceCompletedScreen({ navigation, route }: Props) {
  const bookingId = (route.params as any)?.bookingId ?? "";

  const [booking, setBooking] = useState<any>(null);
  const { template: globalTemplate, loaded: globalTemplateLoaded } = useActiveBillTemplateState();
  const [beforePhoto, setBeforePhoto] = useState<string | null>(null);
  const [afterPhoto, setAfterPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!bookingId || bookingId === "UH-SAMPLE") {
      setBooking({
        id: "UH-DEMO982",
        serviceCategory: "Home Cleaning",
        subServiceName: "Full Home Deep Cleaning",
        vendorName: "Rahul Kumar",
        customerName: "Customer",
        address: "14B Green Avenue, Bangalore",
        price: 599,
        priceLabel: "₹599",
        paymentStatus: "paid",
        rating: 5,
        reviewTags: ["On-time arrival ⏰", "Super polite 👔"],
        scheduledAt: new Date().toISOString(),
      });
      setLoading(false);
      return;
    }

    const unsub = onSnapshot(
      doc(db, "bookings", bookingId),
      async (snap) => {
        if (snap.exists()) {
          const data = { id: snap.id, ...snap.data() } as any;
          setBooking(data);

          const isValidPhotoUrl = (url: any): boolean => {
            return typeof url === "string" && (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:image/"));
          };

          let bPhoto = isValidPhotoUrl(data.beforePhoto) ? data.beforePhoto : null;
          let aPhoto = isValidPhotoUrl(data.afterPhoto) ? data.afterPhoto : null;

          // 1. If stored in subcollections, fetch the actual Base64 / URL
          if (!aPhoto) {
            try {
              const aSnap = await getDoc(doc(db, "bookings", bookingId, "evidence", "afterPhoto"));
              if (aSnap.exists()) {
                const aData = aSnap.data();
                if (isValidPhotoUrl(aData?.afterPhoto)) aPhoto = aData.afterPhoto;
              }
            } catch (_) {}
          }

          if (!bPhoto) {
            try {
              const bSnap = await getDoc(doc(db, "bookings", bookingId, "evidence", "beforePhoto"));
              if (bSnap.exists()) {
                const bData = bSnap.data();
                if (isValidPhotoUrl(bData?.beforePhoto)) bPhoto = bData.beforePhoto;
              }
            } catch (_) {}
          }

          if (!bPhoto || !aPhoto) {
            try {
              const evSnap = await getDoc(doc(db, "bookings", bookingId, "evidence", "photos"));
              if (evSnap.exists()) {
                const evData = evSnap.data();
                if (evData.beforePhoto && !bPhoto && isValidPhotoUrl(evData.beforePhoto)) bPhoto = evData.beforePhoto;
                if (evData.afterPhoto && !aPhoto && isValidPhotoUrl(evData.afterPhoto)) aPhoto = evData.afterPhoto;
              }
            } catch (err) {
              console.warn("[ServiceCompleted] Error fetching evidence photos:", err);
            }
          }

          // 2. If storage path or storage: reference is available, resolve public download URL
          let storageInstance: any = null;
          try {
            storageInstance = getStorage();
          } catch {}
          if (!bPhoto && storageInstance) {
            const bPath = (typeof data.beforePhoto === "string" && data.beforePhoto.startsWith("storage:"))
              ? data.beforePhoto.replace(/^storage:/, "")
              : data.beforePhotoPath;
            if (bPath) {
              try {
                bPhoto = await getDownloadURL(ref(storageInstance, bPath));
              } catch {}
            }
          }
          if (!aPhoto && storageInstance) {
            const aPath = (typeof data.afterPhoto === "string" && data.afterPhoto.startsWith("storage:"))
              ? data.afterPhoto.replace(/^storage:/, "")
              : data.afterPhotoPath;
            if (aPath) {
              try {
                aPhoto = await getDownloadURL(ref(storageInstance, aPath));
              } catch {}
            }
          }

          if (bPhoto) setBeforePhoto(bPhoto);
          if (aPhoto) setAfterPhoto(aPhoto);
        }
        setLoading(false);
      },
      (err) => {
        console.warn("[ServiceCompleted] Error fetching booking:", err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [bookingId]);

  // Effective template: frozen snapshot for issued bills, active global template for upcoming bills
  const { template: activeTemplate, isFrozen: isSnapshotFrozen } =
    resolveEffectiveBookingTemplate(booking, globalTemplate);

  // Status flags
  const isCompleted = booking?.status === "completed";
  const isCancelled = booking?.status === "cancelled";

  // Robust safe date parsing
  const formatScheduledDate = (val?: string) => {
    if (!val) return "Scheduled";
    if (typeof val === "string") {
      if (val.includes("at") || val.includes("AM") || val.includes("PM") || val.includes(",")) {
        return val;
      }
      const d = new Date(val);
      if (!isNaN(d.getTime())) {
        return d.toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
      }
    }
    return String(val);
  };

  const formattedDate = formatScheduledDate(booking?.scheduledAt);

  // Customer & Partner identity resolution
  const currentUser = auth.currentUser;
  const rawCustomerName = booking?.customerName || currentUser?.displayName || "";
  const isGenericName =
    !rawCustomerName ||
    rawCustomerName.toLowerCase() === "urban helpers" ||
    rawCustomerName.toLowerCase() === "customer";
  const customerName = isGenericName ? (currentUser?.displayName || "Valued Customer") : rawCustomerName;
  const customerPhone = booking?.customerPhone || booking?.phone || currentUser?.phoneNumber || "";

  const resolvedBill = resolveCustomerBillData(booking, activeTemplate, {
    customerName,
    customerPhone,
    formattedDate,
    beforePhoto,
    afterPhoto,
  });
  const billCalc = computeCustomerBillTotals(resolvedBill, activeTemplate);

  const total = billCalc.grandTotal;
  const platformFee = billCalc.platformFee;
  const discount = billCalc.discount;
  const gst = billCalc.taxAmount;
  const invoiceNo = resolvedBill.invoiceNumber;
  const customerOrg = resolvedBill.customerOrg;
  const customerAddress = resolvedBill.customerAddress;
  const vendorName = resolvedBill.vendorName;
  const vendorCategory = resolvedBill.vendorCategory;
  const subServiceName = resolvedBill.serviceName;
  const totalInWords = numberToWordsINR(total);

  // Freeze immutable template + bill data snapshot onto completed booking ONLY after Firestore template has loaded
  useEffect(() => {
    if (
      globalTemplateLoaded &&
      booking?.id &&
      booking.status === "completed" &&
      (!booking.invoiceTemplateSnapshot || !booking.invoiceDataSnapshot)
    ) {
      freezeInvoiceOnBooking(booking, activeTemplate, resolvedBill, billCalc);
    }
  }, [
    globalTemplateLoaded,
    booking?.id,
    booking?.status,
    booking?.invoiceTemplateSnapshot,
    booking?.invoiceDataSnapshot,
    activeTemplate,
    resolvedBill,
    billCalc,
  ]);

  const handleDownloadInvoicePDF = async () => {
    try {
      setDownloading(true);
      await generateAndShareInvoicePdf({
        booking,
        template: activeTemplate,
        billData: resolvedBill,
        calc: billCalc,
        freezeIfNeeded: true,
      });
    } catch (err: any) {
      console.warn("Error printing invoice:", err);
      Alert.alert("Download Error", "Could not generate invoice PDF: " + err.message);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintInvoice = async () => {
    try {
      setPrinting(true);
      await printCustomerInvoiceDocument({
        booking,
        template: activeTemplate,
        billData: resolvedBill,
        calc: billCalc,
        freezeIfNeeded: true,
      });
    } catch (err: any) {
      console.warn("Error printing invoice:", err);
      Alert.alert("Print Error", "Could not open print preview: " + err.message);
    } finally {
      setPrinting(false);
    }
  };

  const handleShareInvoice = async () => {
    try {
      await shareInvoiceTextReceipt(resolvedBill, billCalc, activeTemplate);
    } catch (err: any) {
      Alert.alert("Share Error", err?.message || "Could not share invoice.");
    }
  };

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <Pressable style={s.iconBtn} onPress={() => navigation.navigate("HomeDashboard")}>
          <Ionicons name="arrow-back" size={20} color="white" />
        </Pressable>
        <Text style={s.headerTitle}>Order Receipt &amp; Summary</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>
        {/* Status Hero Banner */}
        <Animated.View entering={FadeInDown.duration(380)} style={[
          s.heroBanner,
          {
            borderColor: isCompleted
              ? "rgba(16,185,129,0.3)"
              : isCancelled
              ? "rgba(239,68,68,0.3)"
              : "rgba(0,188,212,0.35)",
          }
        ]}>
          <LinearGradient
            colors={
              isCompleted
                ? ["#065f46", "#042f2e"]
                : isCancelled
                ? ["#7f1d1d", "#450a0a"]
                : ["#0e7490", "#083344"]
            }
            style={[StyleSheet.absoluteFillObject, { borderRadius: 22 }]}
          />
          <View style={[
            s.successIconWrap,
            {
              backgroundColor: isCompleted
                ? "rgba(16,185,129,0.18)"
                : isCancelled
                ? "rgba(239,68,68,0.18)"
                : "rgba(0,188,212,0.18)",
              borderColor: isCompleted ? "#10b981" : isCancelled ? "#ef4444" : "#00bcd4",
            }
          ]}>
            <Ionicons
              name={
                isCompleted
                  ? "checkmark-circle"
                  : isCancelled
                  ? "close-circle"
                  : "time"
              }
              size={38}
              color={isCompleted ? "#10b981" : isCancelled ? "#ef4444" : booking?.status === "service_ended" ? "#f59e0b" : "#00bcd4"}
            />
          </View>
          <Text style={s.heroTitle}>
            {isCompleted
              ? "Service Completed Successfully"
              : isCancelled
              ? "Booking Cancelled"
              : booking?.status === "service_ended"
              ? "Verification & Rating Required"
              : "Service In Progress"}
          </Text>
          <Text style={s.heroSub}>
            {isCompleted
              ? `Your service has been completed and verified by ${booking?.vendorName || "our captain"}.`
              : isCancelled
              ? "This booking was cancelled. Any refund has been processed."
              : booking?.status === "service_ended"
              ? `Partner ${booking?.vendorName || "Technician"} has ended work on site. Please verify the checklist and rate the service to finalize completion.`
              : `Your service is currently active and assigned to ${booking?.vendorName || "our certified partner"}.`}
          </Text>

          {!isCompleted && !isCancelled && (
            booking?.status === "service_ended" ? (
              <Pressable
                style={[s.trackLiveBannerBtn, { backgroundColor: "#f59e0b" }]}
                onPress={() =>
                  navigation.navigate("RatingFeedback", {
                    bookingId: booking?.id || bookingId,
                    vendorName: booking?.vendorName,
                    serviceCategory: booking?.serviceCategory,
                  })
                }
              >
                <Ionicons name="star" size={18} color="#081826" />
                <Text style={s.trackLiveBannerBtnText}>Rate &amp; Finalize Service</Text>
                <Ionicons name="arrow-forward" size={14} color="#081826" />
              </Pressable>
            ) : (
              <Pressable
                style={s.trackLiveBannerBtn}
                onPress={() =>
                  navigation.navigate("LiveTracking", {
                    bookingId: booking?.id || bookingId,
                    categoryId: booking?.serviceId,
                    subServiceId: booking?.subServiceId,
                  })
                }
              >
                <Ionicons name="navigate-circle" size={18} color="#081826" />
                <Text style={s.trackLiveBannerBtnText}>Live Track Partner on Map</Text>
                <Ionicons name="arrow-forward" size={14} color="#081826" />
              </Pressable>
            )
          )}
        </Animated.View>

        {/* Work Verification Photos (Before & After Proof) */}
        {(beforePhoto || afterPhoto) && (
          <Animated.View entering={FadeInDown.delay(60).duration(380)} style={s.photoCard}>
            <View style={s.photoCardHeader}>
              <Ionicons name="camera" size={16} color="#00bcd4" />
              <Text style={s.photoCardTitle}>WORK VERIFICATION PROOF</Text>
            </View>
            <Text style={s.photoCardSub}>Verified photos captured by your technician before and after service</Text>

            <View style={s.photoGrid}>
              {beforePhoto && (
                <View style={s.photoCol}>
                  <Text style={s.photoTag}>Before Service</Text>
                  <Image source={{ uri: beforePhoto }} style={s.proofImg} resizeMode="cover" />
                </View>
              )}
              {afterPhoto && (
                <View style={s.photoCol}>
                  <Text style={s.photoTag}>After Service</Text>
                  <Image source={{ uri: afterPhoto }} style={s.proofImg} resizeMode="cover" />
                </View>
              )}
            </View>
          </Animated.View>
        )}

        {/* Invoice Summary Card */}
        <Animated.View
          entering={FadeInDown.delay(100).duration(380)}
          style={[
            s.invoiceCard,
            {
              borderColor: (activeTemplate.primaryColor || "#059669") + "55",
              borderTopWidth: 3,
              borderTopColor: activeTemplate.primaryColor || "#059669",
            },
          ]}
        >
          <View style={s.invoiceTop}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, flex: 1, paddingRight: 8 }}>
              {activeTemplate.sections.showLogo && resolveBillLogoUrl(activeTemplate.logoUrl) ? (
                <Image
                  source={{ uri: resolveBillLogoUrl(activeTemplate.logoUrl) }}
                  style={{ width: 42, height: 42, borderRadius: 8, backgroundColor: "#fff" }}
                  resizeMode="contain"
                />
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={s.brandTitle}>{activeTemplate.companyName}</Text>
                <Text style={s.brandSub}>
                  {activeTemplate.legalEntity}
                  {activeTemplate.sections.showTaxDetails && activeTemplate.panNumber ? ` • PAN ${activeTemplate.panNumber}` : ""}
                </Text>
                {activeTemplate.sections.showBillHeader && activeTemplate.billHeaderText ? (
                  <Text style={[s.brandSub, { color: activeTemplate.primaryColor || "#10b981", marginTop: 2 }]}>
                    {activeTemplate.billHeaderText}
                  </Text>
                ) : null}
                <Text style={[s.brandSub, { color: "#38bdf8", fontWeight: "700", marginTop: 3 }]}>
                  {activeTemplate.invoiceTitle} #{invoiceNo}
                </Text>
                <Text style={[s.brandSub, { fontSize: 10, marginTop: 2 }]}>
                  {isSnapshotFrozen
                    ? `Issued Snapshot (v${activeTemplate.templateVersion || 1})`
                    : `Active Global Template (v${activeTemplate.templateVersion || 1})`}
                </Text>
              </View>
            </View>
            {activeTemplate.sections.showPaymentBadge && (
              <View
                style={[
                  s.paidBadge,
                  {
                    backgroundColor: (activeTemplate.primaryColor || "#10b981") + "22",
                    borderColor: (activeTemplate.primaryColor || "#10b981") + "55",
                  },
                ]}
              >
                <Ionicons name="checkmark-circle" size={14} color={activeTemplate.primaryColor || "#10b981"} />
                <Text style={[s.paidBadgeText, { color: activeTemplate.primaryColor || "#10b981" }]}>
                  {resolvedBill.paymentStatus}
                </Text>
              </View>
            )}
          </View>

          <View style={s.dashDivider} />

          {/* Details Grid */}
          <View style={s.metaGrid}>
            <View style={s.metaCol}>
              <Text style={s.metaLabel}>BILLED TO (CUSTOMER)</Text>
              <Text style={s.metaValBold}>{customerName}</Text>
              {activeTemplate.sections.showCustomerOrg && customerOrg ? (
                <Text style={[s.metaVal, { color: "#10b981", fontWeight: "700" }]}>{customerOrg}</Text>
              ) : null}
              <Text style={s.metaVal}>Ph: {customerPhone}</Text>
            </View>
            {activeTemplate.sections.showVendorDetails && (
              <View style={s.metaCol}>
                <Text style={s.metaLabel}>SERVICE PARTNER</Text>
                <Text style={s.metaValBold}>{vendorName}</Text>
                <Text style={s.metaVal}>Category: {vendorCategory}</Text>
                <Text style={[s.metaVal, { color: "#10b981", fontWeight: "700" }]}>✓ Verified & Background Checked</Text>
              </View>
            )}
          </View>

          <View style={[s.metaGrid, { marginTop: 6 }]}>
            <View style={s.metaCol}>
              <Text style={s.metaLabel}>SCHEDULED TIME</Text>
              <Text style={s.metaVal}>{formattedDate}</Text>
            </View>
            <View style={s.metaCol}>
              <Text style={s.metaLabel}>LOCATION</Text>
              <Text style={s.metaVal} numberOfLines={2}>{customerAddress}</Text>
            </View>
          </View>

          {/* Star Rating Badge */}
          {booking?.rating && (
            <View style={s.ratingBadgeWrap}>
              <View style={s.ratingStarsRow}>
                {[1, 2, 3, 4, 5].map((st) => (
                  <Ionicons
                    key={st}
                    name={st <= booking.rating ? "star" : "star-outline"}
                    size={14}
                    color="#f59e0b"
                  />
                ))}
                <Text style={s.ratingScoreText}>{booking.rating}.0 Customer Rating</Text>
              </View>
              {booking?.review ? (
                <Text style={s.ratingReviewSnippet}>"{booking.review}"</Text>
              ) : null}
            </View>
          )}

          <View style={s.solidDivider} />

          {/* Line Items Table */}
          <View style={s.tableWrap}>
            <View style={s.tableHeaderRow}>
              <Text style={s.tableHeadText}># ITEM / DESCRIPTION</Text>
              <Text style={s.tableHeadTextRight}>AMOUNT</Text>
            </View>

            <View style={s.tableItemRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.itemTitle}>1. {subServiceName}</Text>
                <Text style={s.itemSub}>
                  Rate: ₹{billCalc.unitPrice.toFixed(2)} • Qty: {billCalc.qty} {resolvedBill.unitLabel}
                </Text>
              </View>
              <Text style={s.itemPrice}>₹{billCalc.lineTotal.toFixed(2)}</Text>
            </View>

            {activeTemplate.sections.showPlatformFee && platformFee > 0 && (
              <View style={s.tableItemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemTitle}>2. Platform & Safety Convenience Fee</Text>
                  <Text style={s.itemSub}>Safety assurance & support • Qty: 1</Text>
                </View>
                <Text style={s.itemPrice}>₹{platformFee.toFixed(2)}</Text>
              </View>
            )}

            {activeTemplate.sections.showTaxDetails && billCalc.taxRate > 0 && (
              <View style={s.tableItemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemTitle}>
                    Taxes ({activeTemplate.taxLabel} {billCalc.taxRate}% {activeTemplate.taxMode === "exclusive" ? "Extra" : "Incl."})
                  </Text>
                  <Text style={s.itemSub}>CGST {(billCalc.taxRate / 2).toFixed(1)}% + SGST {(billCalc.taxRate / 2).toFixed(1)}% • Qty: 1</Text>
                </View>
                <Text style={s.itemPrice}>₹{gst.toFixed(2)}</Text>
              </View>
            )}

            {activeTemplate.sections.showDiscountRow && discount > 0 && (
              <View style={s.tableItemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.itemTitle, { color: "#10b981" }]}>Discount Applied</Text>
                  <Text style={s.itemSub}>{booking?.couponCode || "Special Offer"}</Text>
                </View>
                <Text style={[s.itemPrice, { color: "#10b981" }]}>-₹{discount.toFixed(2)}</Text>
              </View>
            )}

            <View style={s.totalRow}>
              <Text style={s.totalLabel}>Grand Total Paid</Text>
              <Text style={s.totalAmount}>₹{total.toFixed(2)}</Text>
            </View>

            {activeTemplate.sections.showAmountInWords && (
              <View style={{ marginTop: 6, paddingVertical: 6, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)" }}>
                <Text style={{ fontSize: 11, fontStyle: "italic", color: "rgba(255,255,255,0.65)" }}>
                  In words: <Text style={{ fontStyle: "normal", color: "#38bdf8", fontWeight: "700" }}>{totalInWords}</Text>
                </Text>
              </View>
            )}
          </View>

          {/* Bank & Settlement Details */}
          {activeTemplate.sections.showBankDetails && (
            <View style={{ marginTop: 12, backgroundColor: "rgba(255,255,255,0.03)", borderRadius: 10, padding: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" }}>
              <Text style={{ fontSize: 11, fontWeight: "800", color: "#38bdf8", letterSpacing: 0.5, marginBottom: 4 }}>
                BANK DETAILS ({activeTemplate.legalEntity})
              </Text>
              <Text style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", lineHeight: 16 }}>
                {activeTemplate.bankName} • A/c: <Text style={{ color: "white", fontWeight: "700" }}>{activeTemplate.bankAccount}</Text> • IFSC: <Text style={{ color: "white", fontWeight: "700" }}>{activeTemplate.bankIfsc}</Text> • Branch: {activeTemplate.bankBranch}
              </Text>
            </View>
          )}

          {/* Notes & Terms per Global Template */}
          {activeTemplate.sections.showNotes && resolvedBill.additionalNotes ? (
            <View style={{ marginTop: 12, backgroundColor: "rgba(255,255,255,0.04)", borderRadius: 10, padding: 10, borderLeftWidth: 3, borderLeftColor: activeTemplate.primaryColor || "#10b981" }}>
              <Text style={{ fontSize: 11, fontWeight: "800", color: "#e2e8f0", marginBottom: 3 }}>NOTES</Text>
              <Text style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", lineHeight: 16 }}>
                {resolvedBill.additionalNotes}
              </Text>
            </View>
          ) : null}

          {activeTemplate.sections.showTerms && resolvedBill.termsAndConditions ? (
            <View style={{ marginTop: 10, backgroundColor: "rgba(255,255,255,0.02)", borderRadius: 10, padding: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" }}>
              <Text style={{ fontSize: 11, fontWeight: "800", color: "rgba(255,255,255,0.75)", marginBottom: 4 }}>TERMS &amp; CONDITIONS</Text>
              <Text style={{ fontSize: 10.5, color: "rgba(255,255,255,0.6)", lineHeight: 15 }}>
                {resolvedBill.termsAndConditions}
              </Text>
            </View>
          ) : null}

          {/* Statutory Footer */}
          {activeTemplate.sections.showFooter && (
            <View style={s.invoiceFooter}>
              <Ionicons name="receipt-outline" size={14} color="rgba(255,255,255,0.4)" />
              <Text style={s.footerNote}>
                {activeTemplate.billFooterText ? `${activeTemplate.billFooterText} • ` : ""}
                {activeTemplate.hsnSacCode ? `HSN/SAC: ${activeTemplate.hsnSacCode} • ` : ""}
                {activeTemplate.gstNumber ? `GSTIN: ${activeTemplate.gstNumber} • ` : ""}
                {activeTemplate.contactPhone ? `Support: ${activeTemplate.contactPhone}` : ""}
              </Text>
            </View>
          )}
        </Animated.View>

        <View style={{ height: 170 }} />
      </ScrollView>

      {/* Bottom Floating Actions */}
      <View style={s.ctaWrap}>
        {!isCompleted && !isCancelled ? (
          <Pressable
            style={[s.shareBtn, { backgroundColor: "#00bcd4", borderColor: "#00bcd4" }]}
            onPress={() =>
              navigation.navigate("LiveTracking", {
                bookingId: booking?.id || bookingId,
                categoryId: booking?.serviceId,
                subServiceId: booking?.subServiceId,
              })
            }
          >
            <Ionicons name="navigate-circle" size={18} color="#081826" />
            <Text style={[s.shareBtnText, { color: "#081826", fontWeight: "800" }]}>
              Live Track Service on Map
            </Text>
          </Pressable>
        ) : (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              style={[s.shareBtn, { flex: 1, backgroundColor: activeTemplate.primaryColor || "#065f46", borderColor: activeTemplate.primaryColor || "#10b981" }]}
              onPress={handleDownloadInvoicePDF}
              disabled={downloading}
            >
              {downloading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Ionicons name="download-outline" size={17} color="#ffffff" />
                  <Text style={[s.shareBtnText, { color: "#ffffff", fontWeight: "700", fontSize: 13 }]}>PDF Invoice</Text>
                </>
              )}
            </Pressable>
            <Pressable
              style={[s.shareBtn, { paddingHorizontal: 14, backgroundColor: "rgba(255,255,255,0.08)", borderColor: "rgba(255,255,255,0.2)" }]}
              onPress={handlePrintInvoice}
              disabled={printing}
            >
              {printing ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Ionicons name="print-outline" size={17} color="#ffffff" />
                  <Text style={[s.shareBtnText, { color: "#ffffff", fontSize: 13 }]}>Print</Text>
                </>
              )}
            </Pressable>
            <Pressable
              style={[s.shareBtn, { paddingHorizontal: 14, backgroundColor: "rgba(0,188,212,0.14)", borderColor: "rgba(0,188,212,0.35)" }]}
              onPress={handleShareInvoice}
            >
              <Ionicons name="share-social-outline" size={17} color="#00e5ff" />
            </Pressable>
          </View>
        )}

        <Pressable
          style={s.homeBtn}
          onPress={() => navigation.navigate("HomeDashboard")}
        >
          <Text style={s.homeBtnText}>Done • Back to Home</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#081826" },
  center: { justifyContent: "center", alignItems: "center" },
  loadingText: { color: "white", marginTop: 14, fontSize: 15, fontWeight: "600" },
  trackLiveBannerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#00bcd4",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    marginTop: 14,
  },
  trackLiveBannerBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#081826",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.06)",
  },
  headerTitle: { fontSize: 17, fontWeight: "700", color: "white" },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.08)",
    justifyContent: "center",
    alignItems: "center",
  },
  scroll: { paddingHorizontal: 16, paddingTop: 16 },

  // Hero Banner
  heroBanner: {
    borderRadius: 22,
    padding: 20,
    alignItems: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.3)",
  },
  successIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(16,185,129,0.18)",
    borderWidth: 2,
    borderColor: "#10b981",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  heroTitle: { fontSize: 18, fontWeight: "800", color: "white", textAlign: "center" },
  heroSub: {
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },

  // Photo Proof Card
  photoCard: {
    backgroundColor: "#102336",
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  photoCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  photoCardTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#00bcd4",
    letterSpacing: 0.5,
  },
  photoCardSub: {
    fontSize: 11.5,
    color: "rgba(255,255,255,0.6)",
    marginBottom: 12,
  },
  photoGrid: {
    flexDirection: "row",
    gap: 12,
  },
  photoCol: {
    flex: 1,
    gap: 6,
  },
  photoTag: {
    fontSize: 11,
    fontWeight: "700",
    color: "#38bdf8",
  },
  proofImg: {
    width: "100%",
    height: 130,
    borderRadius: 12,
    backgroundColor: "#16283c",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    overflow: "hidden",
  },

  // Invoice Card
  invoiceCard: {
    backgroundColor: "#102336",
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    marginBottom: 16,
  },
  invoiceTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandTitle: { fontSize: 17, fontWeight: "900", color: "#00e5ff", letterSpacing: 0.5 },
  brandSub: { fontSize: 11, fontWeight: "600", color: "rgba(255,255,255,0.5)", marginTop: 2 },
  paidBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(16,185,129,0.15)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.3)",
  },
  paidBadgeText: { fontSize: 11, fontWeight: "800", color: "#10b981", letterSpacing: 0.5 },

  dashDivider: {
    height: 1,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderStyle: "dashed",
    marginVertical: 16,
  },
  solidDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginVertical: 14,
  },

  metaGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  metaCol: { flex: 1 },
  metaLabel: { fontSize: 10, fontWeight: "700", color: "rgba(255,255,255,0.45)", letterSpacing: 0.5 },
  metaValBold: { fontSize: 13, fontWeight: "700", color: "white", marginTop: 3 },
  metaVal: { fontSize: 12, color: "rgba(255,255,255,0.75)", marginTop: 3 },

  ratingBadgeWrap: {
    backgroundColor: "rgba(245,158,11,0.1)",
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.25)",
  },
  ratingStarsRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  ratingScoreText: { fontSize: 13, fontWeight: "700", color: "#f59e0b", marginLeft: 6 },
  ratingReviewSnippet: {
    fontSize: 12,
    fontStyle: "italic",
    color: "rgba(255,255,255,0.8)",
    marginTop: 6,
  },

  // Table
  tableWrap: { marginTop: 4 },
  tableHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  tableHeadText: { fontSize: 11, fontWeight: "700", color: "rgba(255,255,255,0.45)" },
  tableHeadTextRight: { fontSize: 11, fontWeight: "700", color: "rgba(255,255,255,0.45)", textAlign: "right" },
  tableItemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.05)",
  },
  itemTitle: { fontSize: 13, fontWeight: "600", color: "white" },
  itemSub: { fontSize: 11, color: "rgba(255,255,255,0.4)", marginTop: 2 },
  itemPrice: { fontSize: 13, fontWeight: "700", color: "white" },

  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 14,
    marginTop: 6,
  },
  totalLabel: { fontSize: 16, fontWeight: "800", color: "white" },
  totalAmount: { fontSize: 20, fontWeight: "900", color: "#00e5ff" },

  invoiceFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.06)",
  },
  footerNote: { flex: 1, fontSize: 10, color: "rgba(255,255,255,0.4)", lineHeight: 14 },

  // Bottom Floating CTA
  ctaWrap: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingBottom: 32,
    paddingTop: 12,
    backgroundColor: "rgba(8,24,38,0.97)",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
    gap: 10,
  },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(0,188,212,0.12)",
    borderRadius: 22,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(0,188,212,0.3)",
  },
  shareBtnText: { fontSize: 14, fontWeight: "700", color: "#00e5ff" },
  homeBtn: {
    backgroundColor: "#00bcd4",
    borderRadius: 22,
    paddingVertical: 15,
    alignItems: "center",
  },
  homeBtnText: { fontSize: 15, fontWeight: "800", color: "#081826" },
});
