import React, { useEffect, useRef } from "react";
import { Alert } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { RootStackParamList } from "./types";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/services/firebase";
import { collection, query, where, onSnapshot, limit } from "firebase/firestore";
import {
  sendVendorArrivedOTPNotification,
  sendServiceCompletedNotification,
  sendBookingConfirmation,
} from "@/services/notificationService";

// Module 1 — Onboarding / Auth
import SplashScreen from "@/screens/auth/SplashScreen";
import WelcomeScreen from "@/screens/auth/WelcomeScreen";
import SignInScreen from "@/screens/auth/SignInScreen";
import CreateAccountScreen from "@/screens/auth/CreateAccountScreen";
import CreateProfileScreen from "@/screens/auth/CreateProfileScreen";
import OTPVerificationScreen from "@/screens/auth/OTPVerificationScreen";
import ForgotPasswordScreen from "@/screens/auth/ForgotPasswordScreen";
import SystemPermissionsScreen from "@/screens/auth/SystemPermissionsScreen";
import OnboardingHealthScreen from "@/screens/auth/OnboardingHealthScreen";
import OnboardingHomeServicesScreen from "@/screens/auth/OnboardingHomeServicesScreen";
import OnboardingFamilyScreen from "@/screens/auth/OnboardingFamilyScreen";

// Module 2 — Main Dashboard
import HomeDashboardScreen from "@/screens/dashboard/HomeDashboardScreen";
import FitnessDashboardScreen from "@/screens/dashboard/FitnessDashboardScreen";
import FamilyDashboardScreen from "@/screens/dashboard/FamilyDashboardScreen";
import DiscoverScreen from "@/screens/dashboard/DiscoverScreen";
import ShopScreen from "@/screens/dashboard/ShopScreen";
import ShopProductDetailScreen from "@/screens/dashboard/ShopProductDetailScreen";
import OrderHistoryScreen from "@/screens/dashboard/OrderHistoryScreen";
import PointsScreen from "@/screens/dashboard/PointsScreen";
import NearbyUpdatesScreen from "@/screens/dashboard/NearbyUpdatesScreen";
import HealthDashboardScreen from "@/screens/dashboard/HealthDashboardScreen";
import VitalsScreen from "@/screens/health/VitalsScreen";
import MedicalRecordsScreen from "@/screens/dashboard/MedicalRecordsScreen";
import MedicationCenterScreen from "@/screens/dashboard/MedicationCenterScreen";
import EmergencyAssistanceScreen from "@/screens/dashboard/EmergencyAssistanceScreen";
import AICoachScreen from "@/screens/dashboard/AICoachScreen";
import SleepDashboardScreen from "@/screens/dashboard/SleepDashboardScreen";
import SleepTrendsScreen from "@/screens/dashboard/SleepTrendsScreen";
import SleepInfoScreen from "@/screens/dashboard/sleep/SleepInfoScreen";
import NutritionDashboardScreen from "@/screens/dashboard/NutritionDashboardScreen";
import HeartHealthScreen from "@/screens/health/HeartHealthScreen";
import HeartRateScreen from "@/screens/health/HeartRateScreen";
import BloodOxygenScreen from "@/screens/health/BloodOxygenScreen";
import VascularLoadScreen from "@/screens/health/VascularLoadScreen";
import MindfulnessScreen from "@/screens/health/MindfulnessScreen";
import MoodCheckInScreen from "@/screens/health/MoodCheckInScreen";
import BreathingExercisesScreen from "@/screens/health/BreathingExercisesScreen";
import MeditationScreen from "@/screens/health/MeditationScreen";
import StressScreen from "@/screens/health/StressScreen";
import HearingScreen from "@/screens/health/HearingScreen";
import ConnectWatchScreen from "@/screens/health/ConnectWatchScreen";
import DeviceDetailsScreen from "@/screens/health/DeviceDetailsScreen";
import BleDiagnosticsScreen from "@/screens/health/BleDiagnosticsScreen";

// Module 3 — Medical Records
import HealthDataAnalyticsScreen from "@/screens/medical/HealthDataAnalyticsScreen";
import LabReportsHubScreen from "@/screens/medical/LabReportsHubScreen";
import DoctorAdviceScreen from "@/screens/medical/DoctorAdviceScreen";
import BloodTestReportsScreen from "@/screens/medical/BloodTestReportsScreen";
import PrescriptionManagementScreen from "@/screens/medical/PrescriptionManagementScreen";
import VaccinationCenterScreen from "@/screens/medical/VaccinationCenterScreen";

// Module 4 — Fitness
import YogaDashboardScreen from "@/screens/fitness/YogaDashboardScreen";
import CaloriesDashboardScreen from "@/screens/fitness/CaloriesDashboardScreen";
import DailyStepsDashboardScreen from "@/screens/fitness/DailyStepsDashboardScreen";
import PhysiotherapyDashboardScreen from "@/screens/fitness/PhysiotherapyDashboardScreen";
import MeditationDashboardScreen from "@/screens/fitness/MeditationDashboardScreen";
import GymDashboardScreen from "@/screens/fitness/GymDashboardScreen";

// Module 5 — Daily Health
import HydrationDashboardScreen from "@/screens/dailyhealth/HydrationDashboardScreen";
import WeightLogDashboardScreen from "@/screens/dailyhealth/WeightLogDashboardScreen";
import WellnessDashboardScreen from "@/screens/dailyhealth/WellnessDashboardScreen";
import CycleTrackingScreen from "@/screens/health/CycleTrackingScreen";
import AdvancedNutritionDashboardScreen from "@/screens/dailyhealth/AdvancedNutritionDashboardScreen";
import BodyCompositionScreen from "@/screens/dailyhealth/BodyCompositionScreen";
import BloodGlucoseScreen from "@/screens/health/BloodGlucoseScreen";
import AntioxidantIndexScreen from "@/screens/health/AntioxidantIndexScreen";
import AgesIndexScreen from "@/screens/health/AgesIndexScreen";

// Module 6 — Daily Care
import MedicineAlarmScreen from "@/screens/dailycare/MedicineAlarmScreen";
import MedicineHistoryScreen from "@/screens/dailycare/MedicineHistoryScreen";
import SmartRemindersScreen from "@/screens/dailycare/SmartRemindersScreen";
import PersonalHygieneScreen from "@/screens/dailycare/PersonalHygieneScreen";
import HealthPrecautionsScreen from "@/screens/dailycare/HealthPrecautionsScreen";
import HealthCompanionScreen from "@/screens/dailycare/HealthCompanionScreen";

// Profile & Settings
import ProfileScreen from "@/screens/profile/ProfileScreen";
import SettingsScreen from "@/screens/profile/SettingsScreen";

// Notifications
import NotificationsScreen from "@/screens/notifications/NotificationsScreen";

// Services module
import ServicesDashboardScreen from "@/screens/services/ServicesDashboardScreen";
import ServiceCategoryScreen from "@/screens/services/ServiceCategoryScreen";
import ServiceDetailScreen from "@/screens/services/ServiceDetailScreen";
import BookingConfirmedScreen from "@/screens/services/BookingConfirmedScreen";
import LiveTrackingScreen from "@/screens/services/LiveTrackingScreen";
import ServiceInProgressScreen from "@/screens/services/ServiceInProgressScreen";
import ServiceCompletedScreen from "@/screens/services/ServiceCompletedScreen";
import RatingFeedbackScreen from "@/screens/services/RatingFeedbackScreen";
import HomeCleaningScreen from "@/screens/services/HomeCleaningScreen";
import MyBookingsScreen from "@/screens/services/MyBookingsScreen";
import OffersScreen from "@/screens/services/OffersScreen";
import VoiceRecordingAwarenessScreen from "@/screens/services/VoiceRecordingAwarenessScreen";

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Global component that listens to the user's active booking.
 * 1. Triggers a push notification if the vendor arrives.
 * 2. Auto-navigates to the RatingFeedback screen if the vendor completes the job.
 */
function GlobalBookingListener() {
  const { user } = useAuth();
  const navigation = useNavigation<any>();
  const prevBookingStatuses = useRef<Map<string, string>>(new Map());
  const isInitialLoad = useRef<boolean>(true);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "bookings"),
      where("customerId", "==", user.uid),
      where("status", "in", [
        "requested",
        "assigned",
        "accepted",
        "en_route",
        "arrived",
        "in_progress",
        "pending_customer_review",
        "service_ended",
        "completed",
        "cancelled",
      ])
    );

    const unsub = onSnapshot(q, (snap) => {
      // On the initial query snapshot, populate all current booking statuses without triggering transition alerts
      if (isInitialLoad.current) {
        snap.docs.forEach((d) => {
          prevBookingStatuses.current.set(d.id, d.data().status);
        });
        isInitialLoad.current = false;
        return;
      }

      // Process per-document changes accurately for every booking
      snap.docChanges().forEach((change) => {
        const docId = change.doc.id;
        const data = change.doc.data();
        const prevStatus = prevBookingStatuses.current.get(docId);
        const newStatus = data.status;

        if (change.type === "added") {
          // Newly placed booking loaded into query
          prevBookingStatuses.current.set(docId, newStatus);
          return;
        }

        if (change.type === "modified") {
          prevBookingStatuses.current.set(docId, newStatus);

          // 1. Vendor accepts the booking: transition from requested/pending to accepted/assigned
          const wasUnaccepted =
            prevStatus === "requested" ||
            (prevStatus !== undefined && prevStatus !== "accepted" && prevStatus !== "assigned");
          const isNowAccepted =
            (newStatus === "accepted" || newStatus === "assigned") && Boolean(data.vendorId);

          if (wasUnaccepted && isNowAccepted) {
            const serviceName = data.subServiceName || data.serviceCategory || "Service";
            const vendorName = data.vendorName || "Service Partner";
            const scheduledDate = data.bookingDate || data.scheduledAt || "Scheduled Date";
            const scheduledTime = data.bookingTime || "";
            const otp = String(data.otp || "");

            sendBookingConfirmation(
              serviceName,
              vendorName,
              scheduledDate,
              scheduledTime,
              otp,
              docId
            ).catch(console.warn);
          }

          // 2. Transition to arrived: vendor arrived notification with OTP
          if (prevStatus && prevStatus !== "arrived" && newStatus === "arrived") {
            if (data.otp) {
              sendVendorArrivedOTPNotification(String(data.otp), docId);
            }
          }

          // 3. Service submitted for customer review or completed: prompt for rating & feedback
          if (
            prevStatus &&
            (prevStatus === "in_progress" || prevStatus === "arrived" || prevStatus === "accepted") &&
            (newStatus === "pending_customer_review" || newStatus === "service_ended" || newStatus === "completed")
          ) {
            sendServiceCompletedNotification(data.serviceCategory ?? "Service", docId).catch(console.warn);
            navigation.navigate("RatingFeedback", {
              bookingId: docId,
              categoryId: data.serviceCategory,
              subServiceId: data.subServiceName,
              vendorName: data.vendorName,
              serviceCategory: data.serviceCategory,
            });
          }

          // 4. Booking cancelled
          if (prevStatus && prevStatus !== "cancelled" && newStatus === "cancelled") {
            Alert.alert(
              "Booking Cancelled",
              data.cancellationReason || "This booking was cancelled."
            );
          }
        }
      });
    });

    return () => unsub();
  }, [user, navigation]);

  return null;
}

/**
 * Screen graph mirrors the 143 reactions wired into the Figma prototype
 */
export function RootNavigator() {
  return (
    <>
      <GlobalBookingListener />
      <Stack.Navigator
        initialRouteName="Splash"
      screenOptions={{
        headerShown: false,
        // Urban Health-style: fast slide-up with a slight fade
        animation: "slide_from_bottom",
        animationDuration: 320,
        contentStyle: { backgroundColor: "#041423" },
        // Gesture back swipe works out of the box on iOS; enable on Android too
        gestureEnabled: true,
      }}
    >
      {/* Module 1 */}
      <Stack.Screen name="Splash" component={SplashScreen} />
      <Stack.Screen name="Welcome" component={WelcomeScreen} />
      <Stack.Screen name="SignIn" component={SignInScreen} />
      <Stack.Screen name="CreateAccount" component={CreateAccountScreen} />
      <Stack.Screen name="CreateProfile" component={CreateProfileScreen} />
      <Stack.Screen name="OTPVerification" component={OTPVerificationScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="SystemPermissions" component={SystemPermissionsScreen} />
      <Stack.Screen name="OnboardingHealth" component={OnboardingHealthScreen} />
      <Stack.Screen name="OnboardingHomeServices" component={OnboardingHomeServicesScreen} />
      <Stack.Screen name="OnboardingFamily" component={OnboardingFamilyScreen} />

      {/* Module 2 */}
      <Stack.Screen name="HomeDashboard" component={HomeDashboardScreen} />
      <Stack.Screen name="FitnessDashboard" component={FitnessDashboardScreen} />
      <Stack.Screen name="FamilyDashboard" component={FamilyDashboardScreen} />
      <Stack.Screen name="Discover" component={DiscoverScreen} />
      <Stack.Screen name="Shop" component={ShopScreen} />
      <Stack.Screen name="ShopProductDetail" component={ShopProductDetailScreen} />
      <Stack.Screen name="OrderHistory" component={OrderHistoryScreen} />
      <Stack.Screen name="Points" component={PointsScreen} />
      <Stack.Screen name="NearbyUpdates" component={NearbyUpdatesScreen} />
      <Stack.Screen name="HealthDashboard" component={HealthDashboardScreen} />
      <Stack.Screen name="VitalsScreen" component={VitalsScreen} />
      <Stack.Screen name="MedicalRecords" component={MedicalRecordsScreen} />
      <Stack.Screen name="MedicationCenter" component={MedicationCenterScreen} />
      <Stack.Screen name="EmergencyAssistance" component={EmergencyAssistanceScreen} />
      <Stack.Screen name="AICoach" component={AICoachScreen} />
      <Stack.Screen name="SleepDashboard" component={SleepDashboardScreen} />
      <Stack.Screen name="SleepTrends" component={SleepTrendsScreen} />
      <Stack.Screen name="SleepInfo" component={SleepInfoScreen} />
      <Stack.Screen name="NutritionDashboard" component={NutritionDashboardScreen} />
      <Stack.Screen name="HeartHealth" component={HeartHealthScreen} />
      <Stack.Screen name="HeartRate" component={HeartRateScreen} />
      <Stack.Screen name="BloodOxygen" component={BloodOxygenScreen} />
      <Stack.Screen name="VascularLoad" component={VascularLoadScreen} />
      <Stack.Screen name="Mindfulness" component={MindfulnessScreen} />
      <Stack.Screen name="MoodCheckIn" component={MoodCheckInScreen} />
      <Stack.Screen name="BreathingExercises" component={BreathingExercisesScreen} />
      <Stack.Screen name="Meditation" component={MeditationScreen} />
      <Stack.Screen name="Stress" component={StressScreen} />
      <Stack.Screen name="Hearing" component={HearingScreen} />
      <Stack.Screen name="ConnectWatch" component={ConnectWatchScreen} />
      <Stack.Screen name="DeviceDetails" component={DeviceDetailsScreen} />
      <Stack.Screen name="BleDiagnostics" component={BleDiagnosticsScreen} />

      {/* Module 3 */}
      <Stack.Screen name="HealthDataAnalytics" component={HealthDataAnalyticsScreen} />
      <Stack.Screen name="LabReportsHub" component={LabReportsHubScreen} />
      <Stack.Screen name="DoctorAdvice" component={DoctorAdviceScreen} />
      <Stack.Screen name="BloodTestReports" component={BloodTestReportsScreen} />
      <Stack.Screen name="PrescriptionManagement" component={PrescriptionManagementScreen} />
      <Stack.Screen name="VaccinationCenter" component={VaccinationCenterScreen} />

      {/* Module 4 */}
      <Stack.Screen name="YogaDashboard" component={YogaDashboardScreen} />
      <Stack.Screen name="CaloriesDashboard" component={CaloriesDashboardScreen} />
      <Stack.Screen name="DailyStepsDashboard" component={DailyStepsDashboardScreen} />
      <Stack.Screen name="PhysiotherapyDashboard" component={PhysiotherapyDashboardScreen} />
      <Stack.Screen name="MeditationDashboard" component={MeditationDashboardScreen} />
      <Stack.Screen name="GymDashboard" component={GymDashboardScreen} />

      {/* Module 5 */}
      <Stack.Screen name="HydrationDashboard" component={HydrationDashboardScreen} />
      <Stack.Screen name="WeightLogDashboard" component={WeightLogDashboardScreen} />
      <Stack.Screen name="WellnessDashboard" component={WellnessDashboardScreen} />
      <Stack.Screen name="CycleTracking" component={CycleTrackingScreen} />
      <Stack.Screen name="AdvancedNutritionDashboard" component={AdvancedNutritionDashboardScreen} />
      <Stack.Screen name="BodyComposition" component={BodyCompositionScreen} />
      <Stack.Screen name="BloodGlucose" component={BloodGlucoseScreen} />
      <Stack.Screen name="AntioxidantIndex" component={AntioxidantIndexScreen} />
      <Stack.Screen name="AgesIndex" component={AgesIndexScreen} />

      {/* Module 6 */}
      <Stack.Screen name="MedicineAlarm" component={MedicineAlarmScreen} />
      <Stack.Screen name="MedicineHistory" component={MedicineHistoryScreen} />
      <Stack.Screen name="SmartReminders" component={SmartRemindersScreen} />
      <Stack.Screen name="PersonalHygiene" component={PersonalHygieneScreen} />
      <Stack.Screen name="HealthPrecautions" component={HealthPrecautionsScreen} />
      <Stack.Screen name="HealthCompanion" component={HealthCompanionScreen} />

      {/* Profile & Settings */}
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />

      {/* Notifications */}
      <Stack.Screen name="Notifications" component={NotificationsScreen} />

      {/* Services module */}
      <Stack.Screen name="ServicesDashboard" component={ServicesDashboardScreen} />
      <Stack.Screen name="ServiceCategory" component={ServiceCategoryScreen} />
      <Stack.Screen name="ServiceDetail" component={ServiceDetailScreen} />
      <Stack.Screen name="BookingConfirmed" component={BookingConfirmedScreen} />
      <Stack.Screen name="LiveTracking" component={LiveTrackingScreen} />
      <Stack.Screen name="ServiceInProgress" component={ServiceInProgressScreen} />
      <Stack.Screen name="ServiceCompleted" component={ServiceCompletedScreen} />
      <Stack.Screen name="RatingFeedback" component={RatingFeedbackScreen} />
      <Stack.Screen name="HomeCleaning" component={HomeCleaningScreen} />
      <Stack.Screen name="MyBookings" component={MyBookingsScreen} />
      <Stack.Screen name="Offers" component={OffersScreen} />
      <Stack.Screen name="VoiceRecordingAwareness" component={VoiceRecordingAwarenessScreen} />
    </Stack.Navigator>
    </>
  );
}
