import React, { useEffect, useRef } from "react";
import { StyleSheet } from "react-native";
import { NavigationContainer, NavigationContainerRef } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as Notifications from "expo-notifications";
import { RootNavigator } from "@/navigation/RootNavigator";
import {
  registerForPushNotifications,
  setupDefaultNotifications,
  isValidScreen,
  addInAppNotice,
} from "@/services/notificationService";
import { RootStackParamList } from "@/navigation/types";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";

function MainApp({ navigationRef }: { navigationRef: React.RefObject<NavigationContainerRef<RootStackParamList>> }) {
  const { colors, isDark } = useTheme();

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={{
        dark: isDark,
        colors: {
          primary: colors.primary,
          background: colors.background,
          card: colors.card,
          text: colors.text,
          border: colors.cardBorder,
          notification: colors.accent,
        },
      }}
    >
      <StatusBar style={colors.statusBar} />
      <RootNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  // Ref to access navigation from outside React tree (notification taps)
  const navigationRef = useRef<NavigationContainerRef<RootStackParamList>>(null);
  const notifListener = useRef<Notifications.Subscription>();
  const responseListener = useRef<Notifications.Subscription>();
  // Track recently seen notification IDs to block duplicates (identifier -> timestamp)
  const recentNotifIds = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    // ── 1. Register for push notifications + set up defaults ──────────────
    (async () => {
      const token = await registerForPushNotifications();
      if (token) {
        console.log("[App] Expo push token:", token);
      }
      await setupDefaultNotifications();
    })();

    // ── 2. Listener: notification arrives while app is OPEN ───────────────
    notifListener.current = Notifications.addNotificationReceivedListener(
      async (notification) => {
        // ── Strong deduplication: block same identifier within 30 seconds ──
        const nid = notification.request.identifier;
        const now = Date.now();
        const lastSeen = recentNotifIds.current.get(nid);
        if (lastSeen && now - lastSeen < 30000) {
          console.log("[App] Duplicate notification blocked:", nid);
          return;
        }
        recentNotifIds.current.set(nid, now);
        // Clean up old entries > 60s
        recentNotifIds.current.forEach((ts, key) => {
          if (now - ts > 60000) recentNotifIds.current.delete(key);
        });

        const title = notification.request.content.title || "Notification";
        const body = notification.request.content.body || "";

        let tag = "[Notice]";
        if (title.includes("Medication") || title.includes("Medicine")) tag = "[Medicine]";
        else if (title.includes("Hydration")) tag = "[Hydration]";
        else if (title.includes("Step") || title.includes("Move") || title.includes("Workout")) tag = "[Fitness]";
        else if (title.includes("Booking") || title.includes("Helper") || title.includes("Vendor")) tag = "[Service]";
        else if (title.includes("SOS") || title.includes("Emergency")) tag = "[Emergency]";

        await addInAppNotice({
          tag,
          title,
          date: "Just now",
          body,
          isRead: false,
        });
      }
    );

    const handleNotificationResponse = (response: Notifications.NotificationResponse) => {
      const data = response.notification.request.content.data || {};
      const screen = data.screen;
      const bookingId = data.bookingId;

      console.log("[App] User tapped notification with data:", data);

      const performNavigation = () => {
        if (!navigationRef.current?.isReady()) {
          setTimeout(performNavigation, 150);
          return;
        }

        if (isValidScreen(screen)) {
          console.log("[App] Navigating to:", screen, "with params:", data);
          navigationRef.current.navigate(screen as any, {
            bookingId,
            ...data,
          } as any);
        } else if (bookingId) {
          console.log("[App] Fallback navigation to MyBookings for bookingId:", bookingId);
          navigationRef.current.navigate("MyBookings" as any);
        }
      };

      performNavigation();
    };

    // ── 3. Listener: user TAPS a notification while app is running/background ──
    responseListener.current =
      Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);

    // ── 4. Cold Launch: user opened app by tapping notification when app was closed/terminated ──
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        console.log("[App] Cold start from notification response:", response);
        handleNotificationResponse(response);
      }
    }).catch((err) => {
      console.warn("[App] Error checking last notification response:", err);
    });

    return () => {
      if (notifListener.current) {
        Notifications.removeNotificationSubscription(notifListener.current);
      }
      if (responseListener.current) {
        Notifications.removeNotificationSubscription(responseListener.current);
      }
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <MainApp navigationRef={navigationRef} />
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
