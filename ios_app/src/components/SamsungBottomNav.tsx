import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { RootStackParamList } from "@/navigation/types";
import { useTheme } from "@/context/ThemeContext";

export type HealthTab =
  | "Home"
  | "Service"
  | "Health"
  | "Together"
  | "Discover"
  | "Fitness"
  | "Shop";

export interface NavTabItem {
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  route: keyof RootStackParamList;
  label: Exclude<HealthTab, "Home">;
  hasDot: boolean;
}

export const NAV_TABS: NavTabItem[] = [
  { icon: "construct-outline", activeIcon: "construct", route: "ServicesDashboard", label: "Service", hasDot: false },
  { icon: "heart-outline", activeIcon: "heart", route: "HomeDashboard", label: "Health", hasDot: false },
  { icon: "people-outline", activeIcon: "people", route: "FamilyDashboard", label: "Together", hasDot: true },
  { icon: "bag-handle-outline", activeIcon: "bag-handle", route: "Shop", label: "Shop", hasDot: false },
  { icon: "compass-outline", activeIcon: "compass", route: "Discover", label: "Discover", hasDot: true },
  { icon: "barbell-outline", activeIcon: "barbell", route: "FitnessDashboard", label: "Fitness", hasDot: true },
];

const LEFT_TABS = NAV_TABS.slice(0, 3);
const SHOP_TAB = NAV_TABS[3];
const RIGHT_TABS = NAV_TABS.slice(4, 6);

const BAR_HEIGHT = 60;
const HUMP_HEIGHT = 12;
const TOTAL_HEIGHT = BAR_HEIGHT + HUMP_HEIGHT;
const FAB_SIZE = 46;
const FAB_AURA_SIZE = 58;
const SETTINGS_STORAGE_KEY = "@urban_health_app_settings_v1";

const SPRING_PRESS = { damping: 16, stiffness: 380, mass: 0.5 };
const SPRING_ACTIVE = { damping: 15, stiffness: 260, mass: 0.6 };

export interface Props {
  activeRoute?: keyof RootStackParamList;
  activeTab?: HealthTab;
  onTabPress?: (tab: HealthTab) => void;
}

/**
 * Generates the sculpted pill-shaped SVG path with a smooth central crest
 * that cradles the elevated floating action button.
 */
function buildSculptedBarPath(
  width: number,
  barHeight: number,
  humpHeight: number,
  humpHalfWidth: number
): string {
  const safeW = Math.max(width, 240);
  const inset = 0.75;
  const r = barHeight / 2;
  const arcR = r - inset;
  const topY = humpHeight + inset;
  const bottomY = humpHeight + barHeight - inset;
  const apexY = inset + 0.5;
  const cx = safeW / 2;
  const hw = Math.min(humpHalfWidth, cx - r - 4);

  return [
    `M ${r} ${topY}`,
    `L ${cx - hw} ${topY}`,
    `C ${cx - hw * 0.46} ${topY}, ${cx - hw * 0.4} ${apexY}, ${cx} ${apexY}`,
    `C ${cx + hw * 0.4} ${apexY}, ${cx + hw * 0.46} ${topY}, ${cx + hw} ${topY}`,
    `L ${safeW - r} ${topY}`,
    `A ${arcR} ${arcR} 0 0 1 ${safeW - r} ${bottomY}`,
    `L ${r} ${bottomY}`,
    `A ${arcR} ${arcR} 0 0 1 ${r} ${topY}`,
    "Z",
  ].join(" ");
}

interface NavTabButtonProps {
  item: NavTabItem;
  isActive: boolean;
  isDark: boolean;
  compact: boolean;
  barSurfaceColor: string;
  onPress: () => void;
}

function NavTabButton({
  item,
  isActive,
  isDark,
  compact,
  barSurfaceColor,
  onPress,
}: NavTabButtonProps) {
  const pressScale = useSharedValue(1);
  const activeProgress = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    activeProgress.value = withSpring(isActive ? 1 : 0, SPRING_ACTIVE);
  }, [isActive, activeProgress]);

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: pressScale.value * interpolate(activeProgress.value, [0, 1], [1, 1.08]) },
      { translateY: interpolate(activeProgress.value, [0, 1], [0, -1.5]) },
    ],
  }));

  const dotAnimStyle = useAnimatedStyle(() => ({
    opacity: activeProgress.value,
    transform: [{ scale: interpolate(activeProgress.value, [0, 1], [0.2, 1]) }],
  }));

  const activeColor = isDark ? "#FFFFFF" : "#6D28D9";
  const inactiveColor = isDark ? "#8E93A4" : "#52525B";
  const labelInactiveColor = isDark ? "#8E93A4" : "#64748B";
  const indicatorDotColor = isDark ? "#8B5CF6" : "#7C3AED";

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        pressScale.value = withSpring(0.88, SPRING_PRESS);
      }}
      onPressOut={() => {
        pressScale.value = withSpring(1, SPRING_PRESS);
      }}
      style={s.navBtn}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={`${item.label} tab${isActive ? ", currently selected" : ""}`}
    >
      <Animated.View style={[s.iconSlot, iconAnimStyle]}>
        <Ionicons
          name={isActive ? item.activeIcon : item.icon}
          size={compact ? 18 : 19}
          color={isActive ? activeColor : inactiveColor}
        />
        {item.hasDot && !isActive && (
          <View style={[s.badgeDot, { borderColor: barSurfaceColor }]} />
        )}
      </Animated.View>

      <Text
        style={[
          s.navLabel,
          compact && s.navLabelCompact,
          { color: isActive ? activeColor : labelInactiveColor },
          isActive && s.navLabelActive,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
      >
        {item.label}
      </Text>

      <Animated.View
        style={[
          s.activeDot,
          {
            backgroundColor: indicatorDotColor,
            shadowColor: indicatorDotColor,
          },
          dotAnimStyle,
        ]}
      />
    </Pressable>
  );
}

interface CentralShopProps {
  item: NavTabItem;
  isActive: boolean;
  isDark: boolean;
  left: number;
  onPress: () => void;
}

function CentralShopButton({
  item,
  isActive,
  isDark,
  left,
  onPress,
}: CentralShopProps) {
  const pressScale = useSharedValue(1);
  const activeProgress = useSharedValue(isActive ? 1 : 0);
  const pulse = useSharedValue(0);
  const tapFlash = useSharedValue(0);

  useEffect(() => {
    activeProgress.value = withSpring(isActive ? 1 : 0, SPRING_ACTIVE);
  }, [isActive, activeProgress]);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [pulse]);

  const btnAnimStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale:
          pressScale.value *
          interpolate(activeProgress.value, [0, 1], [1, 1.06]),
      },
    ],
  }));

  const auraAnimStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(
        pulse.value,
        [0, 1],
        [isActive ? 0.38 : 0.22, isActive ? 0.68 : 0.46]
      ) + interpolate(tapFlash.value, [0, 1], [0, 0.28]),
    transform: [
      {
        scale:
          interpolate(
            pulse.value,
            [0, 1],
            [0.96, isActive ? 1.15 : 1.10]
          ) + interpolate(tapFlash.value, [0, 1], [0, 0.12]),
      },
    ],
  }));

  const dotAnimStyle = useAnimatedStyle(() => ({
    opacity: activeProgress.value,
    transform: [{ scale: interpolate(activeProgress.value, [0, 1], [0.2, 1]) }],
  }));

  const handlePress = () => {
    tapFlash.value = 1;
    tapFlash.value = withTiming(0, {
      duration: 360,
      easing: Easing.out(Easing.quad),
    });
    onPress();
  };

  const indicatorDotColor = isDark ? "#8B5CF6" : "#7C3AED";

  return (
    <View style={[s.fabSlot, { left }]} pointerEvents="box-none">
      {/* Soft glowing outer halo */}
      <Animated.View
        pointerEvents="none"
        style={[
          s.fabAura,
          {
            backgroundColor: isDark
              ? isActive
                ? "rgba(139, 92, 246, 0.32)"
                : "rgba(139, 92, 246, 0.22)"
              : isActive
                ? "rgba(124, 58, 237, 0.28)"
                : "rgba(124, 58, 237, 0.20)",
            borderColor: isDark
              ? isActive
                ? "rgba(196, 181, 253, 0.52)"
                : "rgba(167, 139, 250, 0.35)"
              : isActive
                ? "rgba(139, 92, 246, 0.42)"
                : "rgba(139, 92, 246, 0.24)",
          },
          auraAnimStyle,
        ]}
      />

      <Animated.View style={btnAnimStyle}>
        <Pressable
          onPress={handlePress}
          onPressIn={() => {
            pressScale.value = withSpring(0.88, SPRING_PRESS);
          }}
          onPressOut={() => {
            pressScale.value = withSpring(1, SPRING_PRESS);
          }}
          style={[
            s.fabShadowWrap,
            {
              shadowColor: isDark ? "#8B5CF6" : "#7C3AED",
              shadowOpacity: isDark
                ? isActive
                  ? 0.8
                  : 0.65
                : isActive
                  ? 0.58
                  : 0.45,
            },
          ]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="tab"
          accessibilityState={{ selected: isActive }}
          accessibilityLabel={`${item.label} tab${isActive ? ", currently selected" : ""}`}
        >
          {isDark ? (
            <LinearGradient
              colors={
                isActive
                  ? ["#DDD6FE", "#A78BFA", "#7C3AED"]
                  : ["#A78BFA", "#7C3AED", "#6366F1"]
              }
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={s.fabRing}
            >
              <LinearGradient
                colors={
                  isActive
                    ? ["#8B5CF6", "#7C3AED", "#6D28D9"]
                    : ["#242338", "#181922"]
                }
                start={{ x: 0.2, y: 0 }}
                end={{ x: 0.8, y: 1 }}
                style={s.fabDarkCore}
              >
                <Ionicons
                  name={isActive ? item.activeIcon : item.icon}
                  size={22}
                  color={isActive ? "#FFFFFF" : "#C4B5FD"}
                />
              </LinearGradient>
            </LinearGradient>
          ) : isActive ? (
            <LinearGradient
              colors={["#DDD6FE", "#A78BFA", "#7C3AED"]}
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={s.fabRing}
            >
              <LinearGradient
                colors={["#7C3AED", "#6D28D9", "#5B21B6"]}
                start={{ x: 0.15, y: 0 }}
                end={{ x: 0.85, y: 1 }}
                style={s.fabDarkCore}
              >
                <Ionicons name={item.activeIcon} size={22} color="#FFFFFF" />
              </LinearGradient>
            </LinearGradient>
          ) : (
            <LinearGradient
              colors={["#8B5CF6", "#7C3AED", "#6D28D9"]}
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={s.fabLightCore}
            >
              <Ionicons name={item.icon} size={22} color="#FFFFFF" />
            </LinearGradient>
          )}
        </Pressable>
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          s.shopActiveDot,
          {
            backgroundColor: indicatorDotColor,
            shadowColor: indicatorDotColor,
          },
          dotAnimStyle,
        ]}
      />
    </View>
  );
}

export default function SamsungBottomNav({
  activeRoute,
  activeTab,
  onTabPress,
}: Props) {
  const navigation = useNavigation<any>();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const rawGradId = useId();
  const gradId = `uhNavBg_${rawGradId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const keyboardProgress = useSharedValue(0);
  const hapticEnabledRef = useRef(true);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(SETTINGS_STORAGE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw);
        if (typeof parsed?.hapticFeedback === "boolean") {
          hapticEnabledRef.current = parsed.hapticFeedback;
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      keyboardProgress.value = withTiming(1, {
        duration: 200,
        easing: Easing.out(Easing.cubic),
      });
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
      keyboardProgress.value = withTiming(0, {
        duration: 220,
        easing: Easing.out(Easing.cubic),
      });
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [keyboardProgress]);

  const horizontalMargin = windowWidth < 360 ? 10 : 14;
  const barWidth = Math.min(windowWidth - horizontalMargin * 2, 520);
  const compact = windowWidth < 375;
  const centerGapWidth = compact ? 54 : 60;
  const bottomOffset = insets.bottom > 0 ? Math.max(insets.bottom - 8, 14) : 14;

  const barPath = useMemo(
    () => buildSculptedBarPath(barWidth, BAR_HEIGHT, HUMP_HEIGHT, compact ? 48 : 54),
    [barWidth, compact]
  );

  const normalizedActiveTab = activeTab === "Home" ? "Service" : activeTab;

  const isTabActive = (item: NavTabItem) =>
    activeRoute ? activeRoute === item.route : normalizedActiveTab === item.label;

  const triggerHaptic = () => {
    if (Platform.OS === "android" && hapticEnabledRef.current) {
      try {
        Vibration.vibrate(10);
      } catch {
        // Ignore on unsupported hardware
      }
    }
  };

  const handleTabPress = (item: NavTabItem) => {
    triggerHaptic();
    if (onTabPress) {
      onTabPress(item.label);
    } else if (!isTabActive(item)) {
      navigation.navigate(item.route);
    }
  };

  const containerAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(keyboardProgress.value, [0, 1], [1, 0]),
    transform: [
      {
        translateY: interpolate(
          keyboardProgress.value,
          [0, 1],
          [0, TOTAL_HEIGHT + bottomOffset + 24]
        ),
      },
    ],
  }));

  const barTopColor = isDark ? "#1E2028" : "#FFFFFF";
  const barBottomColor = isDark ? "#15171D" : "#F8F8FB";
  const barBorderColor = isDark ? "rgba(255, 255, 255, 0.10)" : "#E8EAF2";
  const barSurfaceColor = isDark ? "#191B22" : "#FFFFFF";

  return (
    <Animated.View
      style={[
        s.outerWrapper,
        { bottom: bottomOffset },
        containerAnimStyle,
      ]}
      pointerEvents={keyboardVisible ? "none" : "box-none"}
    >
      <View
        style={[
          s.barContainer,
          {
            width: barWidth,
            height: TOTAL_HEIGHT,
            shadowColor: isDark ? "#000000" : "#1E1B4B",
            shadowOpacity: isDark ? 0.52 : 0.12,
          },
        ]}
        pointerEvents="box-none"
      >
        {/* Android elevation shadow backing aligned to the main capsule */}
        {Platform.OS === "android" && (
          <View
            pointerEvents="none"
            style={[
              s.androidShadowBacking,
              {
                backgroundColor: barSurfaceColor,
              },
            ]}
          />
        )}

        {/* Sculpted capsule SVG background */}
        <View style={s.svgLayer} pointerEvents="none">
          <Svg
            width={barWidth}
            height={TOTAL_HEIGHT}
            viewBox={`0 0 ${barWidth} ${TOTAL_HEIGHT}`}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={barTopColor} />
                <Stop offset="100%" stopColor={barBottomColor} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d={barPath}
              fill={`url(#${gradId})`}
              stroke={barBorderColor}
              strokeWidth={1.15}
            />
          </Svg>
        </View>

        {/* Left & Right tab groups inside the main pill body */}
        <View style={s.tabsRow} pointerEvents="box-none">
          <View style={s.tabGroup}>
            {LEFT_TABS.map((item) => (
              <NavTabButton
                key={item.route}
                item={item}
                isActive={isTabActive(item)}
                isDark={isDark}
                compact={compact}
                barSurfaceColor={barSurfaceColor}
                onPress={() => handleTabPress(item)}
              />
            ))}
          </View>

          <View style={{ width: centerGapWidth }} pointerEvents="none" />

          <View style={s.tabGroup}>
            {RIGHT_TABS.map((item) => (
              <NavTabButton
                key={item.route}
                item={item}
                isActive={isTabActive(item)}
                isDark={isDark}
                compact={compact}
                barSurfaceColor={barSurfaceColor}
                onPress={() => handleTabPress(item)}
              />
            ))}
          </View>
        </View>

        {/* Elevated Central Shop Button */}
        <CentralShopButton
          item={SHOP_TAB}
          isActive={isTabActive(SHOP_TAB)}
          isDark={isDark}
          left={(barWidth - FAB_AURA_SIZE) / 2}
          onPress={() => handleTabPress(SHOP_TAB)}
        />
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  outerWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 999,
  },
  barContainer: {
    position: "relative",
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    overflow: "visible",
  },
  androidShadowBacking: {
    position: "absolute",
    top: HUMP_HEIGHT + 2,
    left: 2,
    right: 2,
    height: BAR_HEIGHT - 4,
    borderRadius: (BAR_HEIGHT - 4) / 2,
    elevation: 6,
    zIndex: 1,
  },
  svgLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
    elevation: 7,
    zIndex: 2,
  },
  tabsRow: {
    position: "absolute",
    top: HUMP_HEIGHT,
    left: 0,
    right: 0,
    height: BAR_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    elevation: 8,
    zIndex: 3,
  },
  tabGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: "100%",
  },
  navBtn: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
  },
  iconSlot: {
    width: 28,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  badgeDot: {
    position: "absolute",
    top: 0,
    right: 2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FF5722",
    borderWidth: 1.2,
  },
  navLabel: {
    fontSize: 9.5,
    lineHeight: 11,
    marginTop: 2,
    fontWeight: "500",
    letterSpacing: -0.15,
    textAlign: "center",
  },
  navLabelCompact: {
    fontSize: 8.8,
    letterSpacing: -0.25,
  },
  navLabelActive: {
    fontWeight: "700",
  },
  activeDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    marginTop: 2.5,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 4,
    elevation: 2,
  },
  fabSlot: {
    position: "absolute",
    top: 2,
    width: FAB_AURA_SIZE,
    height: FAB_AURA_SIZE,
    alignItems: "center",
    justifyContent: "center",
    elevation: 10,
    zIndex: 20,
  },
  fabAura: {
    position: "absolute",
    width: FAB_AURA_SIZE,
    height: FAB_AURA_SIZE,
    borderRadius: FAB_AURA_SIZE / 2,
    borderWidth: 1,
  },
  fabShadowWrap: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 12,
  },
  fabLightCore: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.32)",
  },
  fabRing: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    padding: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  fabDarkCore: {
    width: "100%",
    height: "100%",
    borderRadius: (FAB_SIZE - 4) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  shopActiveDot: {
    position: "absolute",
    bottom: -3,
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 4,
    zIndex: 2,
  },
});
