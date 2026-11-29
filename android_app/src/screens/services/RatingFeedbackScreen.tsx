import React, { useState, useEffect, useRef } from "react";
import {
  ScrollView,
  Text,
  View,
  Pressable,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import Animated, { FadeInDown } from "react-native-reanimated";
import { doc, getDoc, updateDoc, addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "@/services/firebase";
import { submitBookingRating } from "@/services/bookingService";
import { RootStackParamList } from "@/navigation/types";
import { colors } from "@/theme/colors";

type Props = NativeStackScreenProps<RootStackParamList, "RatingFeedback">;

const STAR_LABELS = ["", "Disappointing 😞", "Could be better 😐", "Good service 🙂", "Very good! 😊", "Outstanding! 🌟"];

const COMPLIMENT_TAGS = [
  "On-time arrival ⏰",
  "Super polite & courteous 👔",
  "Clean & hygienic 🧼",
  "Expert craftsmanship 🛠️",
  "Great value for money 💎",
  "Clear communication 💬",
];

const COMPLAINT_REASONS = [
  "Incomplete work / Poor quality",
  "Damaged household property / item",
  "Unprofessional conduct or behavior",
  "Unreasonable overcharging dispute",
  "Safety / Security violation",
];

const TIPS = ["No Tip", "₹50", "₹100", "₹200"];

function getCustomerVerificationChecklist(serviceName: string, categoryName: string, customList?: string[]): string[] {
  if (Array.isArray(customList) && customList.length > 0) {
    return customList;
  }
  const text = `${serviceName || ''} ${categoryName || ''}`.toLowerCase();

  // 1. AC Service
  if (text.includes("ac") || text.includes("air condition") || text.includes("cool")) {
    return [
      "Cooling airflow strength and cold air temperature verified",
      "AC indoor and outdoor unit cleaned with water jet",
      "No water dripping or leakage from indoor unit drain",
      "AC operates quietly without unusual noise or vibration",
      "Remote control functions and swing modes tested",
      "Surrounding floor and wall areas protected and cleaned",
    ];
  }

  // 2. RO Water Purifier
  if (text.includes("ro") || text.includes("water") || text.includes("purif") || text.includes("filter")) {
    return [
      "Water taste, clarity & smell verified",
      "Live TDS meter demonstration shown by technician",
      "New sealed filter packs unboxed in front of customer",
      "Zero leakage around purifier joints and taps",
      "Old replaced filters & parts shown / disposed",
      "Work area left clean and dry",
    ];
  }

  // 3. Pest Control
  if (text.includes("pest") || text.includes("cockroach") || text.includes("termite") || text.includes("bedbug") || text.includes("insect")) {
    return [
      "All requested rooms, kitchen & bathrooms treated",
      "Pest safety precautions and ventilation instructions explained",
      "No stains or damage caused to furniture or painted walls",
      "Food items and utensils were properly covered before spray",
      "Warranty card / follow-up treatment timeline provided",
    ];
  }

  // 4. Plumbing
  if (text.includes("plumb") || text.includes("pipe") || text.includes("drain") || text.includes("tap") || text.includes("leak") || text.includes("faucet")) {
    return [
      "Leakage completely stopped under normal water pressure",
      "Smooth water flow from taps, showers or flush",
      "Replaced parts shown to customer with bill/packaging",
      "No collateral damage to wall tiles or surrounding fixtures",
      "Work area mopped dry and debris cleared",
    ];
  }

  // 5. Electrical
  if (text.includes("electr") || text.includes("wiring") || text.includes("switch") || text.includes("fan") || text.includes("appliance")) {
    return [
      "Appliance, light or switchboard working properly",
      "No flickering, sparks or burning odor during load test",
      "Switch plate, screws and wiring neatly aligned",
      "Main power MCB restored safely after work",
      "Old wiring scraps and burnt parts cleared from site",
    ];
  }

  // 6. Home Cleaning
  if (text.includes("clean") || text.includes("maid") || text.includes("housekeep") || text.includes("mop") || text.includes("scrub")) {
    return [
      "Floors thoroughly swept, vacuumed and mopped",
      "Kitchen surfaces, countertop and sink grease-free",
      "Bathroom tiles, toilet bowl and taps disinfected and descaled",
      "Mirrors, glass panels and window sills wiped clean",
      "Dustbins emptied and trash bags placed appropriately",
      "Personal belongings and furniture handled with care",
    ];
  }

  // 7. General Maintenance
  return [
    "Repaired item/fitting functions smoothly as expected",
    "Work was executed as per discussion and agreed scope",
    "All screws, hinges and fixtures securely anchored",
    "Workplace thoroughly swept and cleaned",
    "Technician demonstrated proper operation before departure",
  ];
}

export default function RatingFeedbackScreen({ navigation, route }: Props) {
  const bookingId = route.params?.bookingId;
  const initialVendorName = route.params?.vendorName || "Service Partner";
  const initialCategory = route.params?.serviceCategory || route.params?.categoryId || "Home Service";

  const [bookingData, setBookingData] = useState<any>(null);
  const [stars, setStars] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([COMPLIMENT_TAGS[0], COMPLIMENT_TAGS[1]]);
  const [activeTip, setActiveTip] = useState(0);
  const [review, setReview] = useState("");
  const [isComplaint, setIsComplaint] = useState(false);
  const [selectedComplaintReason, setSelectedComplaintReason] = useState(COMPLAINT_REASONS[0]);
  const [customerChecklist, setCustomerChecklist] = useState<string[]>([]);
  const [customerChecklistDone, setCustomerChecklistDone] = useState<string[]>([]);
  const [beforePhoto, setBeforePhoto] = useState<string | null>(null);
  const [afterPhoto, setAfterPhoto] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; title: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Live countdown timer for forceful end (10 minutes = 600 seconds)
  const [secondsRemaining, setSecondsRemaining] = useState<number>(600);
  const hasForceEndedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!bookingId) return;
    getDoc(doc(db, "bookings", bookingId))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setBookingData(data);
          const svcName = data.subServiceName || data.serviceCategory || initialCategory;
          const category = data.serviceCategory || initialCategory;
          const list = getCustomerVerificationChecklist(
            svcName,
            category,
            Array.isArray(data.customerChecklist) && data.customerChecklist.length > 0 ? data.customerChecklist : undefined
          );
          setCustomerChecklist(list);
          setCustomerChecklistDone(data.customerChecklistDone || list);

          if (data.beforePhoto && !data.beforePhoto.startsWith("subcollection:")) {
            setBeforePhoto(data.beforePhoto);
          }
          if (data.afterPhoto && !data.afterPhoto.startsWith("subcollection:")) {
            setAfterPhoto(data.afterPhoto);
          }

          // Fallback check in evidence subcollections
          if (!data.beforePhoto || data.beforePhoto.startsWith("subcollection:")) {
            getDoc(doc(db, "bookings", bookingId, "evidence", "beforePhoto"))
              .then((s) => {
                if (s.exists() && s.data().beforePhoto) setBeforePhoto((p) => p || s.data().beforePhoto);
              })
              .catch(() => {});
          }
          if (!data.afterPhoto || data.afterPhoto.startsWith("subcollection:")) {
            getDoc(doc(db, "bookings", bookingId, "evidence", "afterPhoto"))
              .then((s) => {
                if (s.exists() && s.data().afterPhoto) setAfterPhoto((p) => p || s.data().afterPhoto);
              })
              .catch(() => {});
          }
          getDoc(doc(db, "bookings", bookingId, "evidence", "photos"))
            .then((s) => {
              if (s.exists()) {
                const d = s.data();
                if (d.beforePhoto) setBeforePhoto((p) => p || d.beforePhoto);
                if (d.afterPhoto) setAfterPhoto((p) => p || d.afterPhoto);
              }
            })
            .catch(() => {});
        }
      })
      .catch((e) => console.log("[RatingFeedback] error fetching booking:", e));
  }, [bookingId]);

  // Live countdown timer ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!hasForceEndedRef.current) {
            hasForceEndedRef.current = true;
            handleForcefulEnd("Auto-closed after 10-minute verification timeout");
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [bookingId, bookingData]);

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const vendorName = bookingData?.vendorName || initialVendorName;
  const serviceName = bookingData?.subServiceName || bookingData?.serviceCategory || initialCategory;
  const vendorId = bookingData?.vendorId || null;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleCustomerCheck = (item: string) => {
    setCustomerChecklistDone((prev) =>
      prev.includes(item) ? prev.filter((t) => t !== item) : [...prev, item]
    );
  };

  // Intercept Skip or Close with Forceful Ending Warning
  const handlePromptSkipOrClose = () => {
    Alert.alert(
      "⚠️ Forcefully End Service?",
      "Customer verification is required to finalize this booking. If you exit now, the service will be forcefully ended without your feedback and marked completed.",
      [
        {
          text: "Continue Review",
          style: "cancel",
        },
        {
          text: "Forcefully End Now",
          style: "destructive",
          onPress: () => handleForcefulEnd("Customer skipped review"),
        },
      ]
    );
  };

  // Forcefully end the service
  const handleForcefulEnd = async (reason: string) => {
    if (!bookingId) {
      navigation.replace("ServiceCompleted", { bookingId: "UH-DEMO982" });
      return;
    }

    setSubmitting(true);
    try {
      await updateDoc(doc(db, "bookings", bookingId), {
        status: "completed",
        completedAt: serverTimestamp(),
        forcefullyEnded: true,
        forcefullyEndedReason: reason,
        endedBy: "forcefully_ended",
        rated: false,
        customerReviewedAt: serverTimestamp(),
      });

      // Update vendor stats if present
      if (vendorId) {
        try {
          const vRef = doc(db, "vendors", vendorId);
          const vSnap = await getDoc(vRef);
          if (vSnap.exists()) {
            const vData = vSnap.data();
            await updateDoc(vRef, {
              completedJobs: (vData.completedJobs || 0) + 1,
              lastCompletedAt: serverTimestamp(),
            });
          }
        } catch (_) {}
      }

      Alert.alert(
        "Service Forcefully Ended",
        "The service has been forcefully closed without customer feedback.",
        [
          {
            text: "View Bill",
            onPress: () => navigation.replace("ServiceCompleted", { bookingId }),
          },
        ]
      );
    } catch (e: any) {
      console.warn("[handleForcefulEnd] error:", e);
      navigation.replace("ServiceCompleted", { bookingId });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRating = async () => {
    if (!bookingId) {
      navigation.replace("ServiceCompleted", { bookingId: "UH-DEMO982" });
      return;
    }

    setSubmitting(true);
    try {
      // 1. Submit rating & review to booking doc
      await submitBookingRating({
        bookingId,
        rating: stars,
        tags: isComplaint ? [selectedComplaintReason] : selectedTags,
        review: review.trim(),
        tip: activeTip > 0 ? TIPS[activeTip] : undefined,
        vendorId: vendorId || undefined,
      });

      // 2. Officially end and complete the service upon customer feedback
      const hasComplaintFiled = isComplaint || stars <= 2;
      const complaintText = isComplaint ? selectedComplaintReason : "Low Rating (≤2 Stars)";

      const bookingUpdatePayload: Record<string, any> = {
        status: "completed",
        reviewStatus: "customer_review_submitted",
        completedAt: serverTimestamp(),
        customerReviewedAt: serverTimestamp(),
        forcefullyEnded: false,
        endedBy: "customer_feedback",
        customerChecklistDone,
        customerChecklist,
        paymentStatus: "paid",
        rated: true,
        rating: stars,
        hasComplaint: hasComplaintFiled,
      };

      if (hasComplaintFiled) {
        bookingUpdatePayload.complaintReason = complaintText;
        bookingUpdatePayload.complaintStatus = "OPEN_INVESTIGATION";
        bookingUpdatePayload.complaintNotes = review.trim() || "Quality dissatisfaction";
      }

      await updateDoc(doc(db, "bookings", bookingId), bookingUpdatePayload);

      // 3. Update vendor completed stats & earnings upon official completion
      if (vendorId) {
        try {
          const vRef = doc(db, "vendors", vendorId);
          const vSnap = await getDoc(vRef);
          if (vSnap.exists()) {
            const vData = vSnap.data();
            const earned = bookingData?.vendorEarnings || Math.round((bookingData?.price || 399) * 0.8);
            await updateDoc(vRef, {
              completedJobs: (vData.completedJobs || 0) + 1,
              totalEarnings: (vData.totalEarnings || 0) + earned,
              todayEarnings: (vData.todayEarnings || 0) + earned,
              lastCompletedAt: serverTimestamp(),
            });
          }
        } catch (_) {}
      }

      // 4. If complaint filed or rating <= 2, register in complaints & lock vendor profile
      if (isComplaint || stars <= 2) {
        try {
          await addDoc(collection(db, "complaints"), {
            bookingId,
            vendorId: vendorId || "unknown",
            vendorName,
            customerName: bookingData?.customerName || "Customer",
            customerPhone: bookingData?.customerPhone || "",
            complaintReason: isComplaint ? selectedComplaintReason : "Low Rating (≤2 Stars)",
            customerNotes: review.trim() || "Quality dissatisfaction",
            stars,
            status: "OPEN_INVESTIGATION",
            createdAt: serverTimestamp(),
          });

          // Auto-lock vendor profile pending admin review
          if (vendorId) {
            await updateDoc(doc(db, "vendors", vendorId), {
              status: "locked",
              isLocked: true,
              lockReason: `Locked due to Customer Complaint on Booking #${bookingId.slice(-6).toUpperCase()}: ${isComplaint ? selectedComplaintReason : "Low Quality Score"}`,
              lockedAt: serverTimestamp(),
            });
          }
        } catch (compErr) {
          console.warn("[RatingFeedback] Could not auto-lock vendor:", compErr);
        }
      }

      if (isComplaint || stars <= 2) {
        Alert.alert(
          "🚨 Complaint Escalated",
          "Your complaint has been escalated directly to Senior Incident Management. The partner's profile has been placed on hold pending quality investigation.",
          [
            {
              text: "View Receipt",
              onPress: () => navigation.replace("ServiceCompleted", { bookingId }),
            },
          ]
        );
      } else {
        navigation.replace("ServiceCompleted", { bookingId });
      }
    } catch (e: any) {
      Alert.alert("Error", e.message || "Failed to submit feedback.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <Pressable
          style={s.iconBtn}
          onPress={handlePromptSkipOrClose}
        >
          <Ionicons name="close" size={20} color="white" />
        </Pressable>
        <Text style={s.headerTitle}>Rate &amp; Review</Text>
        <Pressable
          style={s.skipHeaderBtn}
          onPress={handlePromptSkipOrClose}
        >
          <Text style={s.skipHeaderText}>Skip</Text>
        </Pressable>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>
        {/* Forceful Ending Warning & Live Countdown Banner */}
        <Animated.View entering={FadeInDown.duration(340)} style={s.forcefulWarningCard}>
          <LinearGradient
            colors={["rgba(245, 158, 11, 0.16)", "rgba(180, 83, 9, 0.08)"]}
            style={[StyleSheet.absoluteFillObject, { borderRadius: 16 }]}
          />
          <View style={s.forcefulWarningHeader}>
            <View style={s.forcefulWarningIconWrap}>
              <Ionicons name="time" size={18} color="#f59e0b" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.forcefulWarningTitle}>ACTION REQUIRED: SERVICE COMPLETION</Text>
              <Text style={s.forcefulWarningSubtitle}>
                Service will only officially end once you submit feedback below. Otherwise, it will be forcefully ended automatically.
              </Text>
            </View>
          </View>

          <View style={s.countdownTimerBar}>
            <View style={s.countdownTag}>
              <Ionicons name="alert-circle" size={14} color="#f87171" />
              <Text style={s.countdownTagText}>Auto Force-End In</Text>
            </View>
            <View style={s.timerDigitsBox}>
              <Text style={s.timerDigitsText}>{formatCountdown(secondsRemaining)}</Text>
            </View>
          </View>
        </Animated.View>

        {/* Hero Partner Info */}
        <Animated.View entering={FadeInDown.delay(50).duration(380)} style={s.hero}>
          <LinearGradient
            colors={["#10283b", "#091724"]}
            style={[StyleSheet.absoluteFillObject, { borderRadius: 20 }]}
          />
          <View style={s.avatarWrap}>
            <Ionicons name="person" size={26} color="#00bcd4" />
          </View>
          <View style={s.heroTextWrap}>
            <View style={s.verifiedRow}>
              <Ionicons name="shield-checkmark" size={13} color="#10b981" />
              <Text style={s.verifiedText}>Verified Professional</Text>
            </View>
            <Text style={s.vendorName}>{vendorName}</Text>
            <Text style={s.serviceSub}>{serviceName}</Text>
          </View>
        </Animated.View>

        {/* ── 1. Work Verification Proof Photos Card ────────────────────────── */}
        <Animated.View entering={FadeInDown.delay(65).duration(380)} style={s.card}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="camera" size={20} color="#00bcd4" />
              <Text style={[s.cardTitle, { marginBottom: 0 }]}>Work Verification Proof Photos</Text>
            </View>
            <View style={{ backgroundColor: "rgba(0,188,212,0.15)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }}>
              <Text style={{ fontSize: 11, fontWeight: "800", color: "#00bcd4" }}>
                {(beforePhoto ? 1 : 0) + (afterPhoto ? 1 : 0)}/2 Photos
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", marginBottom: 12 }}>
            Inspect photos captured by the technician on site before and after service:
          </Text>

          <View style={s.photosRow}>
            {/* Before Photo */}
            <Pressable
              style={s.photoThumbWrap}
              onPress={() => beforePhoto && setPreviewPhoto({ url: beforePhoto, title: "Before Service Proof Photo" })}
            >
              {beforePhoto ? (
                <>
                  <Image source={{ uri: beforePhoto }} style={s.photoThumbImg} resizeMode="cover" />
                  <View style={s.photoTag}>
                    <Text style={s.photoTagText}>BEFORE</Text>
                  </View>
                  <View style={s.zoomTag}>
                    <Ionicons name="expand" size={13} color="#fff" />
                  </View>
                </>
              ) : (
                <View style={s.photoPlaceholder}>
                  <Ionicons name="image-outline" size={26} color="rgba(255,255,255,0.3)" />
                  <Text style={s.photoPlaceholderText}>Before Photo</Text>
                </View>
              )}
            </Pressable>

            {/* After Photo */}
            <Pressable
              style={s.photoThumbWrap}
              onPress={() => afterPhoto && setPreviewPhoto({ url: afterPhoto, title: "After Service Proof Photo" })}
            >
              {afterPhoto ? (
                <>
                  <Image source={{ uri: afterPhoto }} style={s.photoThumbImg} resizeMode="cover" />
                  <View style={[s.photoTag, { backgroundColor: "rgba(16,185,129,0.85)" }]}>
                    <Text style={s.photoTagText}>AFTER</Text>
                  </View>
                  <View style={s.zoomTag}>
                    <Ionicons name="expand" size={13} color="#fff" />
                  </View>
                </>
              ) : (
                <View style={s.photoPlaceholder}>
                  <Ionicons name="checkmark-done" size={26} color="rgba(16,185,129,0.4)" />
                  <Text style={s.photoPlaceholderText}>After Photo</Text>
                </View>
              )}
            </Pressable>
          </View>
        </Animated.View>

        {/* ── 2. Technician Completed Checklist Card ────────────────────────── */}
        {((bookingData?.checklist && bookingData.checklist.length > 0) || customerChecklist.length > 0) && (
          <Animated.View entering={FadeInDown.delay(75).duration(380)} style={s.card}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="shield-checkmark" size={20} color="#10b981" />
                <Text style={[s.cardTitle, { marginBottom: 0 }]}>Technician Completed Checklist</Text>
              </View>
              <View style={{ backgroundColor: "rgba(16,185,129,0.15)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }}>
                <Text style={{ fontSize: 11, fontWeight: "800", color: "#10b981" }}>
                  {(bookingData?.checklistDone?.length || customerChecklist.length)} Completed
                </Text>
              </View>
            </View>
            <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", marginBottom: 12 }}>
              Verified standard operating procedures recorded by technician:
            </Text>

            <View style={{ gap: 6 }}>
              {((bookingData?.checklist && bookingData.checklist.length > 0) ? bookingData.checklist : customerChecklist).map((item: string, idx: number) => {
                const label = typeof item === "string" ? item : (item as any)?.label || `Task ${idx + 1}`;
                const isMarked = Array.isArray(bookingData?.checklistDone)
                  ? bookingData.checklistDone.includes(label)
                  : true; // Default true if vendor submitted
                return (
                  <View
                    key={idx}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      backgroundColor: "rgba(16,185,129,0.08)",
                      borderWidth: 1,
                      borderColor: "rgba(16,185,129,0.25)",
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      borderRadius: 10,
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={17} color="#10b981" />
                    <Text style={{ flex: 1, fontSize: 12.5, color: "#d1fae5", fontWeight: "600" }}>{label}</Text>
                    <Text style={{ fontSize: 10, fontWeight: "800", color: "#34d399", backgroundColor: "rgba(16,185,129,0.2)", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                      ✓ Tech Done
                    </Text>
                  </View>
                );
              })}
            </View>
          </Animated.View>
        )}

        {/* Stars Rating */}
        <Animated.View entering={FadeInDown.delay(80).duration(380)} style={s.card}>
          <Text style={s.cardTitle}>How would you rate the service?</Text>
          <View style={s.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable
                key={star}
                onPress={() => {
                  setStars(star);
                  if (star <= 2) setIsComplaint(true);
                }}
                hitSlop={8}
                style={s.starTouch}
              >
                <Ionicons
                  name={star <= stars ? "star" : "star-outline"}
                  size={42}
                  color={star <= stars ? "#f59e0b" : "rgba(255,255,255,0.2)"}
                />
              </Pressable>
            ))}
          </View>
          <Text style={s.starSentiment}>{STAR_LABELS[stars]}</Text>
        </Animated.View>

        {/* Customer Quality Checklist Verification */}
        {customerChecklist.length > 0 && (
          <Animated.View entering={FadeInDown.delay(100).duration(380)} style={s.card}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <Ionicons name="checkbox" size={20} color="#10b981" />
              <Text style={s.cardTitle}>Verify Service Steps Completed</Text>
            </View>
            <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", marginBottom: 12 }}>
              Confirm each step executed by the technician:
            </Text>
            <View style={{ gap: 8 }}>
              {customerChecklist.map((item, idx) => {
                const isChecked = customerChecklistDone.includes(item);
                return (
                  <Pressable
                    key={idx}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      backgroundColor: isChecked ? "rgba(16,185,129,0.12)" : "rgba(255,255,255,0.04)",
                      borderWidth: 1,
                      borderColor: isChecked ? "rgba(16,185,129,0.4)" : "rgba(255,255,255,0.08)",
                      padding: 10,
                      borderRadius: 10,
                    }}
                    onPress={() => toggleCustomerCheck(item)}
                  >
                    <Ionicons
                      name={isChecked ? "checkbox" : "square-outline"}
                      size={20}
                      color={isChecked ? "#10b981" : "rgba(255,255,255,0.4)"}
                    />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 13,
                        color: isChecked ? "#ffffff" : "rgba(255,255,255,0.7)",
                        fontWeight: isChecked ? "600" : "400",
                      }}
                    >
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        )}

        {/* File Complaint / Issue Toggle */}
        <Animated.View entering={FadeInDown.delay(120).duration(380)} style={s.card}>
          <View style={s.complaintHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[s.cardTitle, { marginBottom: 2 }]}>Report Service Complaint</Text>
              <Text style={s.complaintSub}>Flag serious property damage, safety, or quality issue</Text>
            </View>
            <Pressable
              style={[s.toggleBtn, isComplaint && s.toggleBtnActive]}
              onPress={() => setIsComplaint(!isComplaint)}
            >
              <Ionicons
                name={isComplaint ? "warning" : "warning-outline"}
                size={16}
                color={isComplaint ? "#ffffff" : "rgba(255,255,255,0.6)"}
              />
              <Text style={[s.toggleText, isComplaint && s.toggleTextActive]}>
                {isComplaint ? "Complaint Active" : "Report"}
              </Text>
            </Pressable>
          </View>

          {isComplaint && (
            <View style={s.complaintOptionsWrap}>
              <Text style={s.selectLabel}>Select primary issue:</Text>
              {COMPLAINT_REASONS.map((reason) => (
                <Pressable
                  key={reason}
                  style={[s.reasonChip, selectedComplaintReason === reason && s.reasonChipActive]}
                  onPress={() => setSelectedComplaintReason(reason)}
                >
                  <Ionicons
                    name={selectedComplaintReason === reason ? "radio-button-on" : "radio-button-off"}
                    size={16}
                    color={selectedComplaintReason === reason ? "#ef4444" : "#94a3b8"}
                  />
                  <Text style={[s.reasonText, selectedComplaintReason === reason && s.reasonTextActive]}>
                    {reason}
                  </Text>
                </Pressable>
              ))}
              <View style={s.lockNotice}>
                <Ionicons name="lock-closed" size={14} color="#ef4444" />
                <Text style={s.lockNoticeText}>
                  Submitting a complaint will freeze the vendor's profile pending Admin review.
                </Text>
              </View>
            </View>
          )}
        </Animated.View>

        {/* Compliments / Tags (if not a complaint) */}
        {!isComplaint && (
          <Animated.View entering={FadeInDown.delay(160).duration(380)} style={s.card}>
            <Text style={s.cardTitle}>What did you like the most?</Text>
            <View style={s.tagsGrid}>
              {COMPLIMENT_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    onPress={() => toggleTag(tag)}
                    style={[s.tagChip, active && s.tagChipActive]}
                  >
                    <Text style={[s.tagText, active && s.tagTextActive]}>{tag}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        )}

        {/* Write Review */}
        <Animated.View entering={FadeInDown.delay(200).duration(380)} style={s.card}>
          <Text style={s.cardTitle}>{isComplaint ? "Detailed Issue Description" : "Share your thoughts (Optional)"}</Text>
          <TextInput
            style={s.reviewInput}
            placeholder={isComplaint ? "Please describe what happened in detail..." : "Tell us about the service quality, cleanliness, or recommendations..."}
            placeholderTextColor="rgba(255,255,255,0.3)"
            multiline
            value={review}
            onChangeText={setReview}
          />
        </Animated.View>

        {/* Tip Captain (if not complaint) */}
        {!isComplaint && (
          <Animated.View entering={FadeInDown.delay(240).duration(380)} style={s.card}>
            <View style={s.tipHeader}>
              <View>
                <Text style={s.cardTitle}>Tip {vendorName}</Text>
                <Text style={s.tipSub}>100% of the tip goes directly to your professional</Text>
              </View>
              <Ionicons name="heart" size={20} color="#ec4899" />
            </View>
            <View style={s.tipGrid}>
              {TIPS.map((tip, i) => {
                const active = activeTip === i;
                return (
                  <Pressable
                    key={tip}
                    onPress={() => setActiveTip(i)}
                    style={[s.tipBtn, active && s.tipBtnActive]}
                  >
                    <Text style={[s.tipText, active && s.tipTextActive]}>{tip}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Bottom CTA */}
      <View style={s.cta}>
        <Pressable
          style={[s.submitBtn, submitting && s.btnDisabled, isComplaint && { backgroundColor: "#ef4444" }]}
          onPress={handleSubmitRating}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="white" />
          ) : (
            <View style={s.submitContent}>
              <Text style={s.submitBtnText}>{isComplaint ? "Submit Complaint & Lock Partner" : "Submit & View Bill"}</Text>
              <Ionicons name="arrow-forward" size={18} color="white" />
            </View>
          )}
        </Pressable>
      </View>

      {/* Full Photo Preview Modal */}
      <Modal visible={!!previewPhoto} transparent animationType="fade">
        <View style={s.modalBackdrop}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle} numberOfLines={1}>{previewPhoto?.title || "Verification Photo"}</Text>
            <Pressable onPress={() => setPreviewPhoto(null)} style={s.modalCloseBtn}>
              <Ionicons name="close" size={22} color="#fff" />
            </Pressable>
          </View>
          {previewPhoto?.url && (
            <Image
              source={{ uri: previewPhoto.url }}
              style={s.modalFullImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#081826" },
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
  skipHeaderBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  skipHeaderText: { color: "rgba(255,255,255,0.6)", fontSize: 14, fontWeight: "600" },
  scroll: { paddingHorizontal: 16, paddingTop: 16 },

  // Hero
  hero: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  avatarWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "rgba(0,188,212,0.15)",
    borderWidth: 1.5,
    borderColor: "#00bcd4",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  heroTextWrap: { flex: 1 },
  verifiedRow: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 2 },
  verifiedText: { fontSize: 11, color: "#10b981", fontWeight: "600" },
  vendorName: { fontSize: 17, fontWeight: "700", color: "white" },
  serviceSub: { fontSize: 13, color: "rgba(255,255,255,0.6)", marginTop: 2 },

  // Cards
  card: {
    backgroundColor: "#102336",
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.07)",
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: "white", marginBottom: 12 },

  // Stars
  starsRow: { flexDirection: "row", justifyContent: "center", gap: 10, marginVertical: 8 },
  starTouch: { padding: 4 },
  starSentiment: {
    textAlign: "center",
    color: "#f59e0b",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 6,
  },

  // Complaint
  complaintHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  complaintSub: { fontSize: 11.5, color: "rgba(255,255,255,0.5)", marginTop: 1 },
  toggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  toggleBtnActive: {
    backgroundColor: "#dc2626",
    borderColor: "#ef4444",
  },
  toggleText: { fontSize: 12, color: "rgba(255,255,255,0.7)", fontWeight: "600" },
  toggleTextActive: { color: "#ffffff", fontWeight: "700" },
  complaintOptionsWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
    gap: 8,
  },
  selectLabel: { fontSize: 12, color: "rgba(255,255,255,0.6)", fontWeight: "600" },
  reasonChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#091724",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  reasonChipActive: {
    borderColor: "#ef4444",
    backgroundColor: "rgba(239,68,68,0.12)",
  },
  reasonText: { fontSize: 13, color: "rgba(255,255,255,0.8)", fontWeight: "500", flex: 1 },
  reasonTextActive: { color: "#fca5a5", fontWeight: "700" },
  lockNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(239,68,68,0.1)",
    padding: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  lockNoticeText: { fontSize: 11, color: "#fca5a5", flex: 1, lineHeight: 15 },

  // Tags
  tagsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tagChip: {
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  tagChipActive: {
    backgroundColor: "rgba(0,188,212,0.15)",
    borderColor: "#00bcd4",
  },
  tagText: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "500" },
  tagTextActive: { color: "#00e5ff", fontWeight: "700" },

  // Review Input
  reviewInput: {
    backgroundColor: "#091724",
    borderRadius: 14,
    padding: 14,
    color: "white",
    fontSize: 14,
    minHeight: 88,
    textAlignVertical: "top",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },

  // Tip
  tipHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  tipSub: { fontSize: 11, color: "rgba(255,255,255,0.5)", marginTop: 2 },
  tipGrid: { flexDirection: "row", gap: 8 },
  tipBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
  },
  tipBtnActive: {
    backgroundColor: "rgba(236,72,153,0.18)",
    borderColor: "#ec4899",
  },
  tipText: { fontSize: 13, fontWeight: "700", color: "rgba(255,255,255,0.7)" },
  tipTextActive: { color: "#f472b6" },

  // CTA
  cta: {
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
  },
  submitBtn: {
    backgroundColor: "#00bcd4",
    borderRadius: 24,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  btnDisabled: { opacity: 0.7 },
  submitContent: { flexDirection: "row", alignItems: "center", gap: 8 },
  submitBtnText: { fontSize: 16, fontWeight: "700", color: "#081826" },

  // Forceful Ending Warning Banner
  forcefulWarningCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.35)",
    backgroundColor: "rgba(245,158,11,0.06)",
  },
  forcefulWarningHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  forcefulWarningIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(245,158,11,0.2)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.4)",
  },
  forcefulWarningTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#f59e0b",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  forcefulWarningSubtitle: {
    fontSize: 12,
    color: "rgba(255,255,255,0.72)",
    lineHeight: 16,
  },
  countdownTimerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(245,158,11,0.2)",
  },
  countdownTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(239,68,68,0.14)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)",
  },
  countdownTagText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#fca5a5",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  timerDigitsBox: {
    backgroundColor: "#07131e",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.5)",
  },
  timerDigitsText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#f59e0b",
    fontVariant: ["tabular-nums"],
    letterSpacing: 1,
  },

  // Photos & Preview Modal
  photosRow: { flexDirection: "row", gap: 12, marginTop: 4 },
  photoThumbWrap: {
    flex: 1,
    height: 145,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#091724",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    position: "relative",
  },
  photoThumbImg: { width: "100%", height: "100%" },
  photoPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.03)",
    gap: 4,
  },
  photoPlaceholderText: { fontSize: 11, color: "rgba(255,255,255,0.4)", fontWeight: "600" },
  photoTag: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "rgba(0,0,0,0.72)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  photoTagText: { fontSize: 10, fontWeight: "800", color: "#fff" },
  zoomTag: {
    position: "absolute",
    bottom: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.65)",
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalHeader: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  modalTitle: { fontSize: 16, fontWeight: "700", color: "#fff", flex: 1 },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalFullImage: {
    width: Dimensions.get("window").width - 32,
    height: Dimensions.get("window").height * 0.7,
    borderRadius: 16,
  },
});
