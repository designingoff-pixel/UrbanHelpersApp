import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import {
  ScrollView,
  RefreshControl,
  Text,
  View,
  Pressable,
  StyleSheet,
  TextInput,
  StatusBar,
  Modal,
  Alert,
  Image,
  BackHandler,
  FlatList,
  useWindowDimensions,
  ImageSourcePropType,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useFocusEffect } from "@react-navigation/native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
} from "react-native-reanimated";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RootStackParamList } from "@/navigation/types";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import SamsungBottomNav from "@/components/SamsungBottomNav";
import { SERVICE_LOCAL_IMAGES, getServiceLocalImage } from "@/assets/serviceImages";
import { SERVICE_CATEGORIES, ServiceCategory, SubService } from "./servicesData";
import { useServiceCategories } from "@/services/firestoreServices";
import { subscribeToUserBookings, cancelBooking, Booking } from "@/services/bookingService";
import { getInAppNotices } from "@/services/notificationService";
import { db } from "@/services/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";

type Props = NativeStackScreenProps<RootStackParamList, "ServicesDashboard">;

const APP_LOGO = require("../../../assets/icon.png");

interface HeroSlide {
  id: string;
  badge: string;
  title: string;
  sub: string;
  btnText: string;
  surfaceColors: [string, string];
  image: ImageSourcePropType;
  action: () => void;
}

interface SearchSubServiceHit {
  category: ServiceCategory;
  subService: SubService;
}

function formatBookingDate(val: any): string {
  if (!val) return "Scheduled";
  if (typeof val === "string") return val;
  if (val.toDate && typeof val.toDate === "function") {
    try {
      const d: Date = val.toDate();
      return d.toLocaleDateString("en-IN", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_) {
      return "Scheduled";
    }
  }
  return "Scheduled";
}

function ServiceImage({
  source,
  fallback,
  style,
  resizeMode = "cover",
}: {
  source: ImageSourcePropType;
  fallback: ImageSourcePropType;
  style: any;
  resizeMode?: "cover" | "contain";
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [source]);

  const hasValidSource =
    Boolean(source) &&
    !(
      typeof source === "object" &&
      !Array.isArray(source) &&
      "uri" in source &&
      !source.uri
    );

  return (
    <Image
      source={failed || !hasValidSource ? fallback : source}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailed(true)}
    />
  );
}

function CategorySkeletonGrid({
  cardWidth,
  cardBg,
  borderColor,
  pulseBg,
}: {
  cardWidth: number;
  cardBg: string;
  borderColor: string;
  pulseBg: string;
}) {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.9, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.45, { duration: 750, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [opacity]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View style={s.catGrid}>
      {[0, 1, 2, 3].map((idx) => (
        <Animated.View
          key={idx}
          style={[
            s.catCard,
            { width: cardWidth, backgroundColor: cardBg, borderColor },
            animStyle,
          ]}
        >
          <View style={[s.catImageWrap, { backgroundColor: pulseBg }]} />
          <View style={[s.skelLineLg, { backgroundColor: pulseBg }]} />
          <View style={[s.skelLineSm, { backgroundColor: pulseBg }]} />
        </Animated.View>
      ))}
    </View>
  );
}

export default function ServicesDashboardScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();

  const [activeView, setActiveView] = useState<"main" | "explore">("main");
  const [searchText, setSearchText] = useState("");
  const [exploreTag, setExploreTag] = useState<"all" | "popular" | "home" | "care">("all");
  const [locationName, setLocationName] = useState("Coimbatore");
  const [locationModal, setLocationModal] = useState(false);
  const [sideMenuVisible, setSideMenuVisible] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const slideRef = useRef<FlatList<HeroSlide>>(null);
  const [activeBooking, setActiveBooking] = useState<Booking | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const { categories: liveCategories, loading: categoriesLoading } = useServiceCategories();

  // Palette combining Reference 3's crisp light aesthetic with Urban Helper's exact green identity
  const ui = useMemo(
    () =>
      isDark
        ? {
            bg: "#0c0e14",
            surface: "#141923",
            card: "#141923",
            cardSoft: "#1a2130",
            border: "rgba(255, 255, 255, 0.08)",
            text: "#f8fafc",
            textSec: "#94a3b8",
            textMuted: "#64748b",
            brand: "#10b981",
            brandDark: "#059669",
            brandTint: "rgba(16, 185, 129, 0.14)",
            brandBorder: "rgba(16, 185, 129, 0.30)",
            sosBg: "rgba(239, 68, 68, 0.16)",
            sosBorder: "rgba(239, 68, 68, 0.34)",
            sosText: "#f87171",
            shopTint: "rgba(124, 58, 237, 0.16)",
            shopText: "#c4b5fd",
            amberTint: "rgba(245, 158, 11, 0.16)",
            amberText: "#fbbf24",
            skeleton: "#1e2636",
            shadowOpacity: 0.25,
          }
        : {
            bg: "#F7F8F6",
            surface: "#FFFFFF",
            card: "#FFFFFF",
            cardSoft: "#F2F4F1",
            border: "#E9EDE9",
            text: "#202520",
            textSec: "#858B85",
            textMuted: "#9BA19B",
            brand: "#059669",
            brandDark: "#047857",
            brandTint: "#ECFDF5",
            brandBorder: "#A7F3D0",
            sosBg: "#FEF2F2",
            sosBorder: "#FECACA",
            sosText: "#DC2626",
            shopTint: "#F5F3FF",
            shopText: "#7C3AED",
            amberTint: "#FFFBEB",
            amberText: "#D97706",
            skeleton: "#ECEFEC",
            shadowOpacity: 0.06,
          },
    [isDark]
  );

  // Responsive layout metrics
  const horizontalPad = screenWidth < 360 ? 14 : 18;
  const gridGap = 12;
  const cardWidth = Math.floor((screenWidth - horizontalPad * 2 - gridGap) / 2);
  const bannerWidth = screenWidth - horizontalPad * 2;
  const bottomNavClearance = Math.max(insets.bottom, 16) + 102;
  const topInsetPad = Math.max(insets.top + 8, 42);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem("@urban_health_user_profile_v2");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.avatarUri) setUserAvatar(parsed.avatarUri);
        }
      } catch {}
    })();
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getInAppNotices()
        .then((list) => {
          if (active) {
            setUnreadNotifCount(list.filter((n) => !n.isRead).length);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (user?.uid) {
        const q = query(collection(db, "bookings"), where("customerId", "==", user.uid));
        const snap = await getDocs(q);
        const list: Booking[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as any) });
        });
        list.sort((a, b) => {
          const tA =
            (a as any).createdAt?.toMillis?.() ||
            ((a as any).createdAt ? new Date((a as any).createdAt).getTime() : 0);
          const tB =
            (b as any).createdAt?.toMillis?.() ||
            ((b as any).createdAt ? new Date((b as any).createdAt).getTime() : 0);
          return tB - tA;
        });
        const active = list.find((b) => b.status !== "completed" && b.status !== "cancelled");
        setActiveBooking(active || null);
      }
      const notices = await getInAppNotices();
      setUnreadNotifCount(notices.filter((n) => !n.isRead).length);
    } catch (err) {
      console.warn("Error refreshing services data:", err);
    } finally {
      setRefreshing(false);
    }
  }, [user?.uid]);

  // Subscribe to real-time user bookings for live home tracking card
  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeToUserBookings(user.uid, (bookings) => {
      if (bookings && bookings.length > 0) {
        const active = bookings.find(
          (b) => b.status !== "completed" && b.status !== "cancelled"
        );
        setActiveBooking(active || null);
      } else {
        setActiveBooking(null);
      }
    });
    return () => unsub();
  }, [user?.uid]);

  const heroSlides: HeroSlide[] = useMemo(
    () => [
      {
        id: "services",
        badge: "EXPERT SERVICES",
        title: "Spotless Home,\nExpert Repairs",
        sub: "Home cleaning, RO, pest control & 10+ verified services.",
        btnText: "Explore Services",
        surfaceColors: ["#0F241B", "#064E3B"],
        image: SERVICE_LOCAL_IMAGES.cleaning,
        action: () => setActiveView("explore"),
      },
      {
        id: "health",
        badge: "AI HEALTHCARE",
        title: "Vitals, Doctors\n& Smart Alarms",
        sub: "Track your health metrics, vitals score & medicine reminders.",
        btnText: "Open Health",
        surfaceColors: ["#122130", "#1E3A5F"],
        image: SERVICE_LOCAL_IMAGES.homecare,
        action: () => navigation.navigate("HomeDashboard"),
      },
      {
        id: "fitness",
        badge: "DAILY FITNESS",
        title: "Crush Daily Steps\n& Workout Goals",
        sub: "Step counter, calories burned, customized workouts & coach.",
        btnText: "Track Fitness",
        surfaceColors: ["#1F1A36", "#3B2870"],
        image: { uri: "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=600&q=80" },
        action: () => navigation.navigate("FitnessDashboard"),
      },
      {
        id: "together",
        badge: "FAMILY & COMMUNITY",
        title: "Caring For Your\nLoved Ones",
        sub: "Elder care, companion check-ins, pet care & emergency support.",
        btnText: "Explore Together",
        surfaceColors: ["#2D1624", "#581C3C"],
        image: SERVICE_LOCAL_IMAGES.pet,
        action: () => navigation.navigate("FamilyDashboard"),
      },
      {
        id: "offers",
        badge: "LIMITED DISCOUNT",
        title: "Save ₹200 On\nYour First Service",
        sub: "Use code URBAN200 at checkout for instant savings.",
        btnText: "View Offers",
        surfaceColors: ["#122A22", "#065F46"],
        image: SERVICE_LOCAL_IMAGES.appliances,
        action: () => navigation.navigate("Offers"),
      },
    ],
    [navigation]
  );

  // Auto-slideshow rotation
  useEffect(() => {
    if (activeView !== "main") return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => {
        const next = (prev + 1) % heroSlides.length;
        try {
          slideRef.current?.scrollToIndex({ index: next, animated: true });
        } catch (_) {}
        return next;
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [heroSlides.length, activeView]);

  const headerOp = useSharedValue(0);
  const headerY = useSharedValue(-14);

  useEffect(() => {
    headerOp.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) });
    headerY.value = withSpring(0, { damping: 18, stiffness: 200 });
  }, [activeView, headerOp, headerY]);

  useEffect(() => {
    if (activeView === "explore") {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        setActiveView("main");
        return true;
      });
      return () => sub.remove();
    }
  }, [activeView]);

  const headerStyle = useAnimatedStyle(() => ({
    opacity: headerOp.value,
    transform: [{ translateY: headerY.value }],
  }));

  const getCategoryImg = useCallback(
    (catId: string): ImageSourcePropType => {
      const found = liveCategories.find((c) => c.id === catId);
      if (found?.imageUrl) {
        return { uri: found.imageUrl };
      }
      return getServiceLocalImage(catId);
    },
    [liveCategories]
  );

  const getCategoryServiceCount = useCallback((cat: ServiceCategory) => {
    const count = cat.subServices?.length || 0;
    return `${count} ${count === 1 ? "service" : "services"}`;
  }, []);

  const openCategory = useCallback(
    (catId: string) => {
      if (catId === "emergency") {
        navigation.navigate("EmergencyAssistance");
      } else {
        navigation.navigate("ServiceCategory", { categoryId: catId });
      }
    },
    [navigation]
  );

  // Popular services derived strictly from existing category subServices marked popular
  const popularServices = useMemo<SearchSubServiceHit[]>(() => {
    const hits: SearchSubServiceHit[] = [];
    liveCategories.forEach((cat) => {
      (cat.subServices || []).forEach((sub) => {
        if (sub.popular) {
          hits.push({ category: cat, subService: sub });
        }
      });
    });
    return hits.slice(0, 8);
  }, [liveCategories]);

  // Real-time search filtering across categories and sub-services
  const trimmedSearch = searchText.trim().toLowerCase();
  const filteredCategories = useMemo(() => {
    let base = liveCategories;
    if (activeView === "explore" && exploreTag !== "all") {
      if (exploreTag === "popular") {
        base = base.filter((c) => c.subServices?.some((s) => s.popular));
      } else if (exploreTag === "home") {
        base = base.filter((c) =>
          ["ro", "cleaning", "pest", "appliance", "hort"].includes(c.id)
        );
      } else if (exploreTag === "care") {
        base = base.filter((c) =>
          ["pet", "homecare", "emergency", "insurance", "delivery", "other"].includes(c.id)
        );
      }
    }
    if (!trimmedSearch) return base;
    return base.filter(
      (cat) =>
        cat.name.toLowerCase().includes(trimmedSearch) ||
        (cat.tagline || "").toLowerCase().includes(trimmedSearch) ||
        (cat.subServices || []).some(
          (sub) =>
            sub.name.toLowerCase().includes(trimmedSearch) ||
            (sub.description || "").toLowerCase().includes(trimmedSearch)
        )
    );
  }, [liveCategories, trimmedSearch, activeView, exploreTag]);

  const matchingSubServices = useMemo<SearchSubServiceHit[]>(() => {
    if (!trimmedSearch) return [];
    const matches: SearchSubServiceHit[] = [];
    liveCategories.forEach((cat) => {
      (cat.subServices || []).forEach((sub) => {
        if (
          sub.name.toLowerCase().includes(trimmedSearch) ||
          (sub.description || "").toLowerCase().includes(trimmedSearch) ||
          cat.name.toLowerCase().includes(trimmedSearch)
        ) {
          matches.push({ category: cat, subService: sub });
        }
      });
    });
    return matches.slice(0, 8);
  }, [liveCategories, trimmedSearch]);

  const firstName = user?.displayName?.split(" ")[0] || "Friend";
  const allCategoryCount = liveCategories.length || SERVICE_CATEGORIES.length;

  const renderSearchBar = (showExploreBtn: boolean) => (
    <View style={[s.searchRow, { paddingHorizontal: horizontalPad }]}>
      <View
        style={[
          s.searchBox,
          {
            backgroundColor: ui.card,
            borderColor: ui.border,
            shadowOpacity: ui.shadowOpacity,
          },
        ]}
      >
        <Ionicons name="search-outline" size={19} color={ui.textSec} />
        <TextInput
          style={[s.searchInput, { color: ui.text }]}
          placeholder="Search services, e.g. cleaning, RO service..."
          placeholderTextColor={ui.textMuted}
          value={searchText}
          onChangeText={setSearchText}
          returnKeyType="search"
        />
        {searchText.length > 0 && (
          <Pressable
            onPress={() => setSearchText("")}
            hitSlop={8}
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={18} color={ui.textMuted} />
          </Pressable>
        )}
        <Pressable
          onPress={() => Alert.alert("Voice Search", "Listening for your voice request...")}
          style={s.micBtn}
          hitSlop={8}
          accessibilityLabel="Voice search"
        >
          <Ionicons name="mic-outline" size={19} color={ui.textSec} />
        </Pressable>
      </View>

      {showExploreBtn && (
        <Pressable
          style={[s.searchActionSquare, { backgroundColor: ui.brand }]}
          onPress={() => setActiveView("explore")}
          accessibilityLabel="Browse all service categories"
        >
          <Ionicons name="options-outline" size={20} color="#ffffff" />
        </Pressable>
      )}
    </View>
  );

  const renderCategoryGrid = (items: ServiceCategory[]) => {
    if (categoriesLoading && items.length === 0) {
      return (
        <View style={{ paddingHorizontal: horizontalPad }}>
          <CategorySkeletonGrid
            cardWidth={cardWidth}
            cardBg={ui.card}
            borderColor={ui.border}
            pulseBg={ui.skeleton}
          />
        </View>
      );
    }

    if (items.length === 0) {
      return (
        <View
          style={[
            s.emptyCard,
            {
              marginHorizontal: horizontalPad,
              backgroundColor: ui.card,
              borderColor: ui.border,
            },
          ]}
        >
          <View style={[s.emptyIconCircle, { backgroundColor: ui.brandTint }]}>
            <Ionicons name="search-outline" size={22} color={ui.brand} />
          </View>
          <Text style={[s.emptyTitle, { color: ui.text }]}>No matching services</Text>
          <Text style={[s.emptySub, { color: ui.textSec }]}>
            Try another keyword or explore all {allCategoryCount} service categories.
          </Text>
          {trimmedSearch.length > 0 && (
            <Pressable
              style={[s.emptyBtn, { backgroundColor: ui.brandTint, borderColor: ui.brandBorder }]}
              onPress={() => setSearchText("")}
            >
              <Text style={[s.emptyBtnText, { color: ui.brand }]}>Clear Search</Text>
            </Pressable>
          )}
        </View>
      );
    }

    return (
      <View style={[s.catGrid, { paddingHorizontal: horizontalPad }]}>
        {items.map((cat) => {
          const fallback = getServiceLocalImage(cat.id);
          const catImg = getCategoryImg(cat.id);
          return (
            <Pressable
              key={cat.id}
              style={({ pressed }) => [
                s.catCard,
                {
                  width: cardWidth,
                  backgroundColor: ui.card,
                  borderColor: ui.border,
                  shadowOpacity: ui.shadowOpacity,
                },
                pressed && { transform: [{ scale: 0.98 }], opacity: 0.95 },
              ]}
              onPress={() => openCategory(cat.id)}
            >
              <View style={[s.catImageWrap, { backgroundColor: ui.cardSoft }]}>
                <ServiceImage source={catImg} fallback={fallback} style={s.catImage} />
              </View>
              <View style={s.catCardMeta}>
                <Text style={[s.catTitle, { color: ui.text }]} numberOfLines={1}>
                  {cat.name}
                </Text>
                <Text style={[s.catCount, { color: ui.textSec }]} numberOfLines={1}>
                  {getCategoryServiceCount(cat)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    );
  };

  const renderOffersBanner = () => (
    <Pressable
      onPress={() => navigation.navigate("Offers")}
      style={({ pressed }) => [
        s.exclusiveOfferCard,
        {
          marginHorizontal: horizontalPad,
          backgroundColor: isDark ? "#064E3B" : ui.brandTint,
          borderColor: isDark ? "#047857" : ui.brandBorder,
        },
        pressed && { opacity: 0.94 },
      ]}
    >
      <View style={s.exclusiveOfferLeft}>
        <View
          style={[
            s.exclusiveBadge,
            { backgroundColor: isDark ? "rgba(255,255,255,0.14)" : "#FFFFFF" },
          ]}
        >
          <Ionicons name="pricetag" size={11} color={isDark ? "#6EE7B7" : ui.brand} />
          <Text style={[s.exclusiveBadgeText, { color: isDark ? "#6EE7B7" : ui.brand }]}>
            EXCLUSIVE OFFERS
          </Text>
        </View>
        <Text style={[s.exclusiveTitle, { color: isDark ? "#FFFFFF" : ui.text }]}>
          Save More with{"\n"}Exclusive Offers
        </Text>
        <Text style={[s.exclusiveSub, { color: isDark ? "rgba(255,255,255,0.78)" : ui.textSec }]}>
          Get the best deals on your favourite services.
        </Text>
        <View style={[s.exclusiveCta, { backgroundColor: isDark ? "#FFFFFF" : ui.brand }]}>
          <Text style={[s.exclusiveCtaText, { color: isDark ? "#064E3B" : "#FFFFFF" }]}>
            View Offers
          </Text>
          <Ionicons
            name="arrow-forward"
            size={13}
            color={isDark ? "#064E3B" : "#FFFFFF"}
          />
        </View>
      </View>

      <View style={s.giftBoxWrap}>
        <View style={[s.giftCardBackdrop, { backgroundColor: isDark ? "rgba(255,255,255,0.1)" : "#FFFFFF" }]}>
          <Ionicons name="gift" size={38} color={isDark ? "#34D399" : ui.brand} />
        </View>
      </View>
    </Pressable>
  );

  return (
    <View style={[s.root, { backgroundColor: ui.bg }]}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor="transparent"
        translucent
      />

      {activeView === "main" ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[s.scrollContent, { paddingTop: topInsetPad }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={ui.brand}
              colors={[ui.brand, "#10b981"]}
            />
          }
        >
          {/* ── 1. HEADER & WELCOME SECTION ────────────────────────── */}
          <Animated.View style={[s.headerBlock, { paddingHorizontal: horizontalPad }, headerStyle]}>
            <View style={s.headerTopRow}>
              <View style={s.headerLeft}>
                <Pressable
                  style={[s.iconSquareBtn, { backgroundColor: ui.card, borderColor: ui.border }]}
                  onPress={() => setSideMenuVisible(true)}
                  accessibilityLabel="Open Menu"
                >
                  <Ionicons name="menu-outline" size={21} color={ui.text} />
                </Pressable>

                <View style={s.brandPillWrap}>
                  <Image source={APP_LOGO} style={s.brandLogoImg} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[
                        s.brandName,
                        { color: ui.text, fontSize: screenWidth < 370 ? 14 : 15.5 },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                    >
                      Urban Helpers
                    </Text>
                    <Pressable
                      style={s.locationRow}
                      onPress={() => setLocationModal(true)}
                      hitSlop={6}
                    >
                      <Ionicons name="location-sharp" size={11} color={ui.brand} />
                      <Text
                        style={[s.locationText, { color: ui.textSec, flexShrink: 1 }]}
                        numberOfLines={1}
                      >
                        {locationName}
                      </Text>
                      <Ionicons name="chevron-down" size={11} color={ui.textMuted} />
                    </Pressable>
                  </View>
                </View>
              </View>

              <View style={s.headerRight}>
                <Pressable
                  style={[s.sosBtn, { backgroundColor: ui.sosBg, borderColor: ui.sosBorder }]}
                  onPress={() => navigation.navigate("EmergencyAssistance")}
                  accessibilityLabel="Emergency SOS"
                >
                  <Ionicons name="warning" size={13} color={ui.sosText} />
                  <Text style={[s.sosBtnText, { color: ui.sosText }]}>SOS</Text>
                </Pressable>

                <Pressable
                  style={[s.iconCircleBtn, { backgroundColor: ui.card, borderColor: ui.border }]}
                  onPress={() => navigation.navigate("Notifications")}
                  accessibilityLabel="Notifications"
                >
                  <Ionicons name="notifications-outline" size={19} color={ui.text} />
                  {unreadNotifCount > 0 && <View style={s.unreadDot} />}
                </Pressable>

                <Pressable
                  style={[s.avatarBtn, { borderColor: ui.brandBorder }]}
                  onPress={() => navigation.navigate("Profile")}
                  accessibilityLabel="Profile"
                >
                  {userAvatar ? (
                    <Image source={{ uri: userAvatar }} style={s.avatarImg} />
                  ) : (
                    <View style={[s.avatarFallback, { backgroundColor: ui.brand }]}>
                      <Text style={s.avatarInitial}>{firstName.charAt(0).toUpperCase()}</Text>
                    </View>
                  )}
                </Pressable>
              </View>
            </View>

            {/* Personalized Greeting */}
            <View style={s.greetingWrap}>
              <Text style={[s.greetingTitle, { color: ui.text }]}>
                Hello, {firstName}
              </Text>
              <Text style={[s.greetingSub, { color: ui.textSec }]}>
                What service do you need today?
              </Text>
            </View>
          </Animated.View>

          {/* ── 2. SEARCH BAR ──────────────────────────────────────── */}
          {renderSearchBar(true)}

          {/* ── SEARCH RESULTS (When user types a query) ───────────── */}
          {trimmedSearch.length > 0 ? (
            <View style={{ marginTop: 18 }}>
              <View style={[s.sectionHeader, { paddingHorizontal: horizontalPad }]}>
                <Text style={[s.sectionTitle, { color: ui.text }]}>
                  Search Results ({filteredCategories.length + matchingSubServices.length})
                </Text>
                <Pressable onPress={() => setSearchText("")}>
                  <Text style={[s.seeAllText, { color: ui.brand }]}>Reset</Text>
                </Pressable>
              </View>

              {matchingSubServices.length > 0 && (
                <View style={{ paddingHorizontal: horizontalPad, gap: 10, marginBottom: 16 }}>
                  {matchingSubServices.map(({ category, subService }) => (
                    <Pressable
                      key={subService.id}
                      style={[
                        s.searchResultRow,
                        { backgroundColor: ui.card, borderColor: ui.border },
                      ]}
                      onPress={() =>
                        navigation.navigate("ServiceDetail", {
                          categoryId: category.id,
                          subServiceId: subService.id,
                        })
                      }
                    >
                      <ServiceImage
                        source={subService.imageUrl ? { uri: subService.imageUrl } : getCategoryImg(category.id)}
                        fallback={getServiceLocalImage(category.id)}
                        style={s.searchResultThumb}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[s.searchResultCat, { color: ui.brand }]}>
                          {category.name.toUpperCase()}
                        </Text>
                        <Text style={[s.searchResultTitle, { color: ui.text }]} numberOfLines={1}>
                          {subService.name}
                        </Text>
                        <Text style={[s.searchResultSub, { color: ui.textSec }]} numberOfLines={1}>
                          {subService.duration} • {subService.price}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={ui.textMuted} />
                    </Pressable>
                  ))}
                </View>
              )}

              {renderCategoryGrid(filteredCategories)}
            </View>
          ) : (
            <>
              {/* ── 3. PROMOTIONAL CAROUSEL ────────────────────────── */}
              <View style={s.carouselWrap}>
                <FlatList
                  ref={slideRef}
                  data={heroSlides}
                  keyExtractor={(item) => item.id}
                  horizontal
                  pagingEnabled
                  snapToInterval={screenWidth}
                  decelerationRate="fast"
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(e) => {
                    const idx = Math.round(e.nativeEvent.contentOffset.x / screenWidth);
                    if (idx >= 0 && idx < heroSlides.length) {
                      setActiveSlide(idx);
                    }
                  }}
                  getItemLayout={(_, index) => ({
                    length: screenWidth,
                    offset: screenWidth * index,
                    index,
                  })}
                  renderItem={({ item }) => (
                    <View style={{ width: screenWidth, paddingHorizontal: horizontalPad }}>
                      <Pressable
                        onPress={item.action}
                        style={({ pressed }) => [
                          s.bannerCard,
                          { width: bannerWidth },
                          pressed && { opacity: 0.95 },
                        ]}
                      >
                        <LinearGradient
                          colors={item.surfaceColors}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={StyleSheet.absoluteFillObject}
                        />
                        <View style={s.bannerContent}>
                          <View style={s.bannerLeft}>
                            <View style={s.bannerBadge}>
                              <Text style={s.bannerBadgeText}>{item.badge}</Text>
                            </View>
                            <Text style={s.bannerTitle} numberOfLines={2}>
                              {item.title}
                            </Text>
                            <Text style={s.bannerSub} numberOfLines={2}>
                              {item.sub}
                            </Text>
                            <View style={[s.bannerCta, { backgroundColor: "#10B981" }]}>
                              <Text style={s.bannerCtaText}>{item.btnText}</Text>
                              <Ionicons name="arrow-forward" size={12} color="#ffffff" />
                            </View>
                          </View>

                          <View style={s.bannerImgWrap}>
                            <ServiceImage
                              source={item.image}
                              fallback={SERVICE_LOCAL_IMAGES.cleaning}
                              style={s.bannerImg}
                              resizeMode="cover"
                            />
                          </View>
                        </View>
                      </Pressable>
                    </View>
                  )}
                />

                {/* Minimal Carousel Indicators */}
                <View style={s.dotsRow}>
                  {heroSlides.map((sl, idx) => (
                    <View
                      key={sl.id}
                      style={[
                        s.dot,
                        { backgroundColor: isDark ? "rgba(255,255,255,0.2)" : "#D8DED8" },
                        idx === activeSlide && [s.dotActive, { backgroundColor: ui.brand }],
                      ]}
                    />
                  ))}
                </View>
              </View>

              {/* ── 4. QUICK ACCESS (Reminders, Points, Nearby Updates) ─ */}
              <View style={[s.quickAccessRow, { paddingHorizontal: horizontalPad }]}>
                <Pressable
                  style={({ pressed }) => [
                    s.quickAccessCard,
                    { backgroundColor: ui.card, borderColor: ui.border, shadowOpacity: ui.shadowOpacity },
                    pressed && { transform: [{ scale: 0.97 }] },
                  ]}
                  onPress={() => navigation.navigate("SmartReminders")}
                >
                  <View style={[s.quickAccessIconCircle, { backgroundColor: ui.brandTint }]}>
                    <Ionicons name="alarm-outline" size={20} color={ui.brand} />
                  </View>
                  <Text style={[s.quickAccessLabel, { color: ui.text }]} numberOfLines={1}>
                    Reminders
                  </Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    s.quickAccessCard,
                    { backgroundColor: ui.card, borderColor: ui.border, shadowOpacity: ui.shadowOpacity },
                    pressed && { transform: [{ scale: 0.97 }] },
                  ]}
                  onPress={() => navigation.navigate("Points")}
                >
                  <View style={[s.quickAccessIconCircle, { backgroundColor: ui.amberTint }]}>
                    <Ionicons name="trophy-outline" size={20} color={ui.amberText} />
                  </View>
                  <Text style={[s.quickAccessLabel, { color: ui.text }]} numberOfLines={1}>
                    Points
                  </Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    s.quickAccessCard,
                    { backgroundColor: ui.card, borderColor: ui.border, shadowOpacity: ui.shadowOpacity },
                    pressed && { transform: [{ scale: 0.97 }] },
                  ]}
                  onPress={() => navigation.navigate("NearbyUpdates")}
                >
                  <View style={[s.quickAccessIconCircle, { backgroundColor: ui.sosBg }]}>
                    <Ionicons name="radio-outline" size={20} color={ui.sosText} />
                  </View>
                  <Text
                    style={[s.quickAccessLabel, { color: ui.text }]}
                    numberOfLines={2}
                    adjustsFontSizeToFit
                    minimumFontScale={0.84}
                  >
                    Nearby Updates
                  </Text>
                </Pressable>
              </View>

              {/* ── ACTIVE BOOKING LIVE TRACKER CARD ──────────────── */}
              {activeBooking && (
                <View style={{ paddingHorizontal: horizontalPad, marginTop: 18 }}>
                  <View
                    style={[
                      s.activeBookingCard,
                      {
                        backgroundColor: ui.card,
                        borderColor: ui.brandBorder,
                        shadowOpacity: ui.shadowOpacity,
                      },
                    ]}
                  >
                    <View style={s.activeBookingTop}>
                      <View style={[s.activeStatusPill, { backgroundColor: ui.brandTint }]}>
                        <View style={[s.pulseDot, { backgroundColor: ui.brand }]} />
                        <Text style={[s.activeStatusText, { color: ui.brand }]}>
                          {activeBooking.status === "in_progress"
                            ? "SERVICE IN PROGRESS"
                            : activeBooking.status === "arrived"
                            ? "PARTNER ARRIVED"
                            : activeBooking.status === "en_route"
                            ? "PARTNER ON THE WAY"
                            : (activeBooking.status as string) === "confirmed" ||
                              activeBooking.status === "accepted" ||
                              activeBooking.status === "assigned"
                            ? "BOOKING CONFIRMED"
                            : "SERVICE REQUESTED"}
                        </Text>
                      </View>

                      {activeBooking.otp ? (
                        <View style={[s.otpBadge, { backgroundColor: ui.cardSoft, borderColor: ui.border }]}>
                          <Text style={[s.otpLabel, { color: ui.textSec }]}>OTP </Text>
                          <Text style={[s.otpValue, { color: ui.text }]}>{activeBooking.otp}</Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={s.activeBookingBody}>
                      <ServiceImage
                        source={getServiceLocalImage(activeBooking.serviceCategory || "cleaning")}
                        fallback={SERVICE_LOCAL_IMAGES.cleaning}
                        style={s.activeBookingThumb}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[s.activeBookingTitle, { color: ui.text }]} numberOfLines={1}>
                          {activeBooking.subServiceName || activeBooking.serviceCategory || "Home Service"}
                        </Text>
                        <Text style={[s.activeBookingMeta, { color: ui.textSec }]} numberOfLines={1}>
                          {formatBookingDate(activeBooking.scheduledAt)}
                        </Text>
                        <Text style={[s.activeBookingMeta, { color: ui.textMuted }]} numberOfLines={1}>
                          {activeBooking.address || "Your Service Location"}
                        </Text>
                      </View>
                    </View>

                    <View style={s.activeBookingActions}>
                      <Pressable
                        style={[s.trackBtn, { backgroundColor: ui.brand }]}
                        onPress={() =>
                          navigation.navigate("LiveTracking", {
                            bookingId: activeBooking.id,
                            categoryId: activeBooking.serviceCategory,
                            subServiceId: activeBooking.subServiceName,
                          })
                        }
                      >
                        <Ionicons name="navigate" size={14} color="#ffffff" />
                        <Text style={s.trackBtnText}>Track Service</Text>
                      </Pressable>

                      {!(
                        activeBooking.status === "in_progress" ||
                        activeBooking.status === "service_ended" ||
                        (activeBooking as any).startedAt ||
                        (activeBooking as any).otpVerified
                      ) && (
                        <Pressable
                          style={[s.cancelBookingBtn, { backgroundColor: ui.sosBg, borderColor: ui.sosBorder }]}
                          onPress={() => {
                            Alert.alert(
                              "Cancel Booking?",
                              "Are you sure you want to cancel this booking? This action cannot be undone.",
                              [
                                { text: "Keep Booking", style: "cancel" },
                                {
                                  text: "Yes, Cancel",
                                  style: "destructive",
                                  onPress: async () => {
                                    try {
                                      await cancelBooking(
                                        activeBooking.id,
                                        user!.uid,
                                        "Service no longer required"
                                      );
                                      setActiveBooking(null);
                                      Alert.alert("Booking Cancelled", "Your booking has been cancelled.");
                                    } catch (e: any) {
                                      Alert.alert("Cancellation Failed", e.message || "Could not cancel booking.");
                                    }
                                  },
                                },
                              ]
                            );
                          }}
                        >
                          <Text style={[s.cancelBookingText, { color: ui.sosText }]}>Cancel</Text>
                        </Pressable>
                      )}

                      <Pressable
                        style={[s.allBookingsBtn, { borderColor: ui.border }]}
                        onPress={() => navigation.navigate("MyBookings")}
                      >
                        <Text style={[s.allBookingsText, { color: ui.textSec }]}>All</Text>
                        <Ionicons name="chevron-forward" size={13} color={ui.textSec} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              )}

              {/* ── 5. EXPLORE SERVICES (Top 4 Categories Grid) ─────── */}
              <View style={[s.sectionHeader, { paddingHorizontal: horizontalPad, marginTop: 22 }]}>
                <Text style={[s.sectionTitle, { color: ui.text }]}>Explore Services</Text>
                <Pressable style={s.seeAllBtn} onPress={() => setActiveView("explore")} hitSlop={8}>
                  <Text style={[s.seeAllText, { color: ui.brand }]}>See All</Text>
                  <Ionicons name="chevron-forward" size={14} color={ui.brand} />
                </Pressable>
              </View>

              {renderCategoryGrid(liveCategories.slice(0, 4))}

              {/* View All Categories CTA */}
              <Pressable
                style={({ pressed }) => [
                  s.viewAllCatsBtn,
                  {
                    marginHorizontal: horizontalPad,
                    backgroundColor: ui.brandTint,
                    borderColor: ui.brandBorder,
                  },
                  pressed && { opacity: 0.9 },
                ]}
                onPress={() => setActiveView("explore")}
              >
                <Text style={[s.viewAllCatsText, { color: ui.brand }]}>
                  View All Categories ({allCategoryCount})
                </Text>
                <Ionicons name="arrow-forward" size={15} color={ui.brand} />
              </Pressable>

              {/* ── 6. POPULAR SERVICES (From Existing Sub-Services) ── */}
              {popularServices.length > 0 && (
                <View style={{ marginTop: 22 }}>
                  <View style={[s.sectionHeader, { paddingHorizontal: horizontalPad }]}>
                    <Text style={[s.sectionTitle, { color: ui.text }]}>Popular Services</Text>
                    <Pressable style={s.seeAllBtn} onPress={() => setActiveView("explore")} hitSlop={8}>
                      <Text style={[s.seeAllText, { color: ui.brand }]}>Browse</Text>
                      <Ionicons name="chevron-forward" size={14} color={ui.brand} />
                    </Pressable>
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: horizontalPad, gap: 12 }}
                  >
                    {popularServices.map(({ category, subService }) => (
                      <Pressable
                        key={subService.id}
                        style={({ pressed }) => [
                          s.popularCard,
                          {
                            backgroundColor: ui.card,
                            borderColor: ui.border,
                            shadowOpacity: ui.shadowOpacity,
                          },
                          pressed && { transform: [{ scale: 0.98 }] },
                        ]}
                        onPress={() =>
                          navigation.navigate("ServiceDetail", {
                            categoryId: category.id,
                            subServiceId: subService.id,
                          })
                        }
                      >
                        <ServiceImage
                          source={
                            subService.imageUrl ? { uri: subService.imageUrl } : getCategoryImg(category.id)
                          }
                          fallback={getServiceLocalImage(category.id)}
                          style={s.popularImg}
                        />
                        <View style={s.popularBody}>
                          <View style={[s.popularTag, { backgroundColor: ui.brandTint }]}>
                            <Text style={[s.popularTagText, { color: ui.brand }]} numberOfLines={1}>
                              {category.name}
                            </Text>
                          </View>
                          <Text style={[s.popularTitle, { color: ui.text }]} numberOfLines={1}>
                            {subService.name}
                          </Text>
                          <View style={s.popularFoot}>
                            <Text style={[s.popularPrice, { color: ui.text }]}>{subService.price}</Text>
                            <Text style={[s.popularDuration, { color: ui.textSec }]}>
                              {subService.duration}
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* ── 7. SERVICE SHORTCUTS (Bookings, Track, Offers, Emergency) ─ */}
              <View style={[s.shortcutsGrid, { paddingHorizontal: horizontalPad }]}>
                <Pressable
                  style={[
                    s.shortcutCard,
                    { backgroundColor: ui.card, borderColor: ui.border, shadowOpacity: ui.shadowOpacity },
                  ]}
                  onPress={() => navigation.navigate("MyBookings")}
                >
                  <View style={[s.shortcutIconCircle, { backgroundColor: ui.brandTint }]}>
                    <Ionicons name="calendar-outline" size={20} color={ui.brand} />
                  </View>
                  <Text style={[s.shortcutTitle, { color: ui.text }]} numberOfLines={1}>
                    My Bookings
                  </Text>
                  <Text style={[s.shortcutSub, { color: ui.textSec }]} numberOfLines={1}>
                    View &amp; manage
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    s.shortcutCard,
                    { backgroundColor: ui.card, borderColor: ui.border, shadowOpacity: ui.shadowOpacity },
                  ]}
                  onPress={() =>
                    navigation.navigate(
                      "LiveTracking",
                      activeBooking
                        ? {
                            bookingId: activeBooking.id,
                            categoryId: activeBooking.serviceCategory,
                            subServiceId: activeBooking.subServiceName,
                          }
                        : undefined
                    )
                  }
                >
                  <View style={[s.shortcutIconCircle, { backgroundColor: ui.shopTint }]}>
                    <Ionicons name="location-outline" size={20} color={ui.shopText} />
                  </View>
                  <Text style={[s.shortcutTitle, { color: ui.text }]} numberOfLines={1}>
                    Track
                  </Text>
                  <Text style={[s.shortcutSub, { color: ui.textSec }]} numberOfLines={1}>
                    Live tracking
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    s.shortcutCard,
                    { backgroundColor: ui.card, borderColor: ui.border, shadowOpacity: ui.shadowOpacity },
                  ]}
                  onPress={() => navigation.navigate("Offers")}
                >
                  <View style={[s.shortcutIconCircle, { backgroundColor: ui.amberTint }]}>
                    <Ionicons name="gift-outline" size={20} color={ui.amberText} />
                  </View>
                  <Text style={[s.shortcutTitle, { color: ui.text }]} numberOfLines={1}>
                    Offers
                  </Text>
                  <Text style={[s.shortcutSub, { color: ui.textSec }]} numberOfLines={1}>
                    Save more
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    s.shortcutCard,
                    { backgroundColor: ui.card, borderColor: ui.border, shadowOpacity: ui.shadowOpacity },
                  ]}
                  onPress={() => navigation.navigate("EmergencyAssistance")}
                >
                  <View style={[s.shortcutIconCircle, { backgroundColor: ui.sosBg }]}>
                    <Text style={[s.sosChipText, { color: ui.sosText }]}>SOS</Text>
                  </View>
                  <Text style={[s.shortcutTitle, { color: ui.text }]} numberOfLines={1}>
                    Emergency
                  </Text>
                  <Text style={[s.shortcutSub, { color: ui.textSec }]} numberOfLines={1}>
                    Get help
                  </Text>
                </Pressable>
              </View>

              {/* ── 8. EXCLUSIVE OFFERS CARD ──────────────────────── */}
              {renderOffersBanner()}
            </>
          )}

          <View style={{ height: bottomNavClearance }} />
        </ScrollView>
      ) : (
        /* ═════════════════════════════════════════════════════════════════════
           VIEW 2: ALL CATEGORIES / EXPLORE SERVICES
           ═════════════════════════════════════════════════════════════════════ */
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[s.scrollContent, { paddingTop: topInsetPad }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={ui.brand}
              colors={[ui.brand, "#10b981"]}
            />
          }
        >
          {/* Clean Top Header */}
          <View style={[s.exploreTopBar, { paddingHorizontal: horizontalPad }]}>
            <Pressable
              style={[s.iconSquareBtn, { backgroundColor: ui.card, borderColor: ui.border }]}
              onPress={() => setActiveView("main")}
              accessibilityLabel="Back to Home"
            >
              <Ionicons name="arrow-back" size={20} color={ui.text} />
            </Pressable>

            <View style={{ flex: 1 }}>
              <Text style={[s.exploreHeaderTitle, { color: ui.text }]}>Explore Services</Text>
              <Text style={[s.exploreHeaderSub, { color: ui.textSec }]}>
                {allCategoryCount} verified home &amp; lifestyle categories
              </Text>
            </View>

            <Pressable
              style={[s.sosBtn, { backgroundColor: ui.sosBg, borderColor: ui.sosBorder }]}
              onPress={() => navigation.navigate("EmergencyAssistance")}
            >
              <Ionicons name="warning" size={13} color={ui.sosText} />
              <Text style={[s.sosBtnText, { color: ui.sosText }]}>SOS</Text>
            </Pressable>
          </View>

          {renderSearchBar(false)}

          {/* Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: horizontalPad, gap: 8, marginTop: 14, marginBottom: 6 }}
          >
            {[
              { id: "all" as const, label: "All Services" },
              { id: "popular" as const, label: "Popular" },
              { id: "home" as const, label: "Home & Appliances" },
              { id: "care" as const, label: "Care & Delivery" },
            ].map((chip) => {
              const selected = exploreTag === chip.id;
              return (
                <Pressable
                  key={chip.id}
                  onPress={() => setExploreTag(chip.id)}
                  style={[
                    s.filterChip,
                    {
                      backgroundColor: selected ? ui.brand : ui.card,
                      borderColor: selected ? ui.brand : ui.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      s.filterChipText,
                      { color: selected ? "#FFFFFF" : ui.textSec },
                    ]}
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={[s.sectionHeader, { paddingHorizontal: horizontalPad, marginTop: 12 }]}>
            <Text style={[s.sectionTitle, { color: ui.text }]}>
              All Categories ({filteredCategories.length})
            </Text>
          </View>

          {renderCategoryGrid(filteredCategories)}

          <View style={{ marginTop: 8 }}>{renderOffersBanner()}</View>

          <View style={{ height: bottomNavClearance }} />
        </ScrollView>
      )}

      {/* ── Location Modal ───────────────────────────────────────── */}
      <Modal transparent visible={locationModal} animationType="fade" onRequestClose={() => setLocationModal(false)}>
        <Pressable style={s.modalBackdrop} onPress={() => setLocationModal(false)}>
          <View style={[s.modalCard, { backgroundColor: ui.card, borderColor: ui.border }]}>
            <Text style={[s.modalTitle, { color: ui.text }]}>Select Location</Text>
            {["Coimbatore", "Bangalore", "Chennai", "Hyderabad", "Mumbai"].map((city) => {
              const selected = city === locationName;
              return (
                <Pressable
                  key={city}
                  style={[s.cityOption, selected && { backgroundColor: ui.brandTint }]}
                  onPress={() => {
                    setLocationName(city);
                    setLocationModal(false);
                  }}
                >
                  <Ionicons
                    name="location"
                    size={18}
                    color={selected ? ui.brand : ui.textMuted}
                  />
                  <Text
                    style={[
                      s.cityOptionText,
                      { color: selected ? ui.brand : ui.text },
                      selected && { fontWeight: "700" },
                    ]}
                  >
                    {city}
                  </Text>
                  {selected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={ui.brand}
                      style={{ marginLeft: "auto" }}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* ── Side Menu Drawer Modal ───────────────────────────────── */}
      <Modal
        visible={sideMenuVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSideMenuVisible(false)}
      >
        <Pressable style={s.drawerBackdrop} onPress={() => setSideMenuVisible(false)}>
          <Pressable
            style={[s.drawerCard, { backgroundColor: ui.card }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[s.drawerHeader, { borderBottomColor: ui.border }]}>
              <View style={s.drawerAvatar}>
                <LinearGradient colors={["#059669", "#10b981"]} style={s.avatarInner}>
                  <Text style={s.avatarInitial}>{firstName.charAt(0).toUpperCase()}</Text>
                </LinearGradient>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[s.drawerUserName, { color: ui.text }]}>
                  {user?.displayName || "Urban User"}
                </Text>
                <Text style={[s.drawerUserEmail, { color: ui.textMuted }]}>
                  {user?.email || "user@urbanhelpers.app"}
                </Text>
              </View>
              <Pressable onPress={() => setSideMenuVisible(false)} style={s.drawerCloseBtn}>
                <Ionicons name="close" size={20} color={ui.textSec} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={s.drawerList}>
              {[
                { label: "My Bookings & Invoices", icon: "calendar-outline", color: "#059669", route: "MyBookings" },
                { label: "Doctor Consultations", icon: "medkit-outline", color: "#0284c7", route: "DoctorAdvice" },
                { label: "Family Safety & SOS Hub", icon: "shield-checkmark-outline", color: "#ef4444", route: "FamilyDashboard" },
                { label: "Urban Store & Gadgets", icon: "bag-handle-outline", color: "#7c3aed", route: "Shop" },
                { label: "Points & Rewards", icon: "gift-outline", color: "#d97706", route: "Points" },
                { label: "App Settings", icon: "settings-outline", color: "#64748b", route: "Settings" },
                { label: "Help & Support", icon: "help-circle-outline", color: "#2563eb", route: "Notifications" },
              ].map((item, idx) => (
                <Pressable
                  key={idx}
                  style={s.drawerItem}
                  onPress={() => {
                    setSideMenuVisible(false);
                    navigation.navigate(item.route as any);
                  }}
                >
                  <View style={[s.drawerIconCircle, { backgroundColor: item.color + "18" }]}>
                    <Ionicons name={item.icon as any} size={18} color={item.color} />
                  </View>
                  <Text style={[s.drawerItemText, { color: ui.text }]}>{item.label}</Text>
                  <Ionicons name="chevron-forward" size={16} color={ui.textMuted} style={{ marginLeft: "auto" }} />
                </Pressable>
              ))}
            </ScrollView>

            <View style={[s.drawerFooter, { borderTopColor: ui.border }]}>
              <Pressable
                style={[s.drawerProfileBtn, { backgroundColor: ui.brandTint }]}
                onPress={() => {
                  setSideMenuVisible(false);
                  navigation.navigate("Profile");
                }}
              >
                <Ionicons name="person-circle-outline" size={18} color={ui.brand} />
                <Text style={[s.drawerProfileText, { color: ui.brand }]}>My Profile</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Existing Floating Bottom Navigation (Strictly Preserved) ── */}
      <SamsungBottomNav activeRoute="ServicesDashboard" />
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 16,
  },

  // Header & Welcome
  headerBlock: {
    marginBottom: 14,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconSquareBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  brandPillWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  brandLogoImg: {
    width: 34,
    height: 34,
    borderRadius: 10,
  },
  brandName: {
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 1,
    minWidth: 0,
  },
  locationText: {
    fontSize: 11.5,
    fontWeight: "600",
    flexShrink: 1,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 0,
  },
  sosBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  sosBtnText: {
    fontSize: 11.5,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  unreadDot: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#EF4444",
  },
  avatarBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatarFallback: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInner: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    fontSize: 15,
    fontWeight: "800",
    color: "#ffffff",
  },
  greetingWrap: {
    marginTop: 14,
  },
  greetingTitle: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  greetingSub: {
    fontSize: 13.5,
    fontWeight: "500",
    marginTop: 2,
  },

  // Search Row
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchBox: {
    flex: 1,
    height: 48,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "500",
    paddingVertical: 0,
  },
  micBtn: {
    paddingLeft: 4,
  },
  searchActionSquare: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#059669",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },

  // Search Results
  searchResultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchResultThumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
  },
  searchResultCat: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  searchResultTitle: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 1,
  },
  searchResultSub: {
    fontSize: 12,
    marginTop: 2,
  },

  // Promotional Carousel
  carouselWrap: {
    marginTop: 18,
  },
  bannerCard: {
    height: 172,
    borderRadius: 22,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 5,
  },
  bannerContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    padding: 18,
    gap: 12,
  },
  bannerLeft: {
    flex: 1.25,
    justifyContent: "center",
  },
  bannerBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.14)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginBottom: 7,
  },
  bannerBadgeText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#A7F3D0",
    letterSpacing: 0.6,
  },
  bannerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#FFFFFF",
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  bannerSub: {
    fontSize: 11.5,
    color: "rgba(255,255,255,0.78)",
    marginTop: 4,
    lineHeight: 15,
  },
  bannerCta: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    marginTop: 10,
  },
  bannerCtaText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  bannerImgWrap: {
    width: 96,
    height: 118,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.18)",
  },
  bannerImg: {
    width: "100%",
    height: "100%",
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotActive: {
    width: 18,
  },

  // Quick Access (Reminders, Points, Nearby Updates)
  quickAccessRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  quickAccessCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  quickAccessIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  quickAccessLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    textAlign: "center",
  },

  // Active Booking Tracker
  activeBookingCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 3,
  },
  activeBookingTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  activeStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  activeStatusText: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  otpBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  otpLabel: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  otpValue: {
    fontSize: 11.5,
    fontWeight: "800",
  },
  activeBookingBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  activeBookingThumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
  },
  activeBookingTitle: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  activeBookingMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  activeBookingActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  trackBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  trackBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#ffffff",
  },
  cancelBookingBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelBookingText: {
    fontSize: 12,
    fontWeight: "700",
  },
  allBookingsBtn: {
    height: 36,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  allBookingsText: {
    fontSize: 12,
    fontWeight: "600",
  },

  // Section Headers
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17.5,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  seeAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: "700",
  },

  // Category 2-Column Grid
  catGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  catCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
    elevation: 2,
  },
  catImageWrap: {
    width: "100%",
    height: 118,
    borderRadius: 13,
    overflow: "hidden",
  },
  catImage: {
    width: "100%",
    height: "100%",
  },
  catCardMeta: {
    paddingHorizontal: 4,
    paddingTop: 9,
    paddingBottom: 4,
  },
  catTitle: {
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  catCount: {
    fontSize: 11.5,
    fontWeight: "500",
    marginTop: 2,
  },

  // Skeleton & Empty
  skelLineLg: {
    height: 13,
    width: "70%",
    borderRadius: 6,
    marginTop: 10,
    marginHorizontal: 4,
  },
  skelLineSm: {
    height: 10,
    width: "45%",
    borderRadius: 5,
    marginTop: 6,
    marginBottom: 4,
    marginHorizontal: 4,
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
  },
  emptyIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: "center",
    marginTop: 4,
    lineHeight: 18,
  },
  emptyBtn: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  emptyBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
  },

  viewAllCatsBtn: {
    marginTop: 14,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  viewAllCatsText: {
    fontSize: 13.5,
    fontWeight: "700",
  },

  // Popular Services Strip
  popularCard: {
    width: 172,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  popularImg: {
    width: "100%",
    height: 92,
  },
  popularBody: {
    padding: 10,
  },
  popularTag: {
    alignSelf: "flex-start",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 5,
  },
  popularTagText: {
    fontSize: 9.5,
    fontWeight: "700",
  },
  popularTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  popularFoot: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
  },
  popularPrice: {
    fontSize: 13.5,
    fontWeight: "800",
  },
  popularDuration: {
    fontSize: 11,
    fontWeight: "500",
  },

  // 4 Shortcuts Row
  shortcutsGrid: {
    flexDirection: "row",
    gap: 8,
    marginTop: 22,
  },
  shortcutCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  shortcutIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 7,
  },
  sosChipText: {
    fontSize: 11.5,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  shortcutTitle: {
    fontSize: 11.5,
    fontWeight: "700",
    textAlign: "center",
  },
  shortcutSub: {
    fontSize: 10,
    marginTop: 2,
    textAlign: "center",
  },

  // Exclusive Offers Card
  exclusiveOfferCard: {
    marginTop: 20,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  exclusiveOfferLeft: {
    flex: 1,
  },
  exclusiveBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginBottom: 8,
  },
  exclusiveBadgeText: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  exclusiveTitle: {
    fontSize: 17,
    fontWeight: "800",
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  exclusiveSub: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  exclusiveCta: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 12,
  },
  exclusiveCtaText: {
    fontSize: 12,
    fontWeight: "800",
  },
  giftBoxWrap: {
    justifyContent: "center",
    alignItems: "center",
  },
  giftCardBackdrop: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },

  // Explore View Header
  exploreTopBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },
  exploreHeaderTitle: {
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  exploreHeaderSub: {
    fontSize: 12,
    marginTop: 1,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: "700",
  },

  // Location Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 14,
  },
  cityOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  cityOptionText: {
    fontSize: 15,
  },

  // Drawer Modal
  drawerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    flexDirection: "row",
  },
  drawerCard: {
    width: "80%",
    maxWidth: 320,
    height: "100%",
    paddingTop: 52,
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  drawerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: "hidden",
  },
  drawerUserName: {
    fontSize: 15.5,
    fontWeight: "800",
  },
  drawerUserEmail: {
    fontSize: 12,
    marginTop: 2,
  },
  drawerCloseBtn: {
    padding: 6,
  },
  drawerList: {
    flex: 1,
    marginTop: 12,
  },
  drawerItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 12,
  },
  drawerIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  drawerItemText: {
    fontSize: 14,
    fontWeight: "600",
  },
  drawerFooter: {
    paddingTop: 14,
    borderTopWidth: 1,
  },
  drawerProfileBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    borderRadius: 12,
  },
  drawerProfileText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
