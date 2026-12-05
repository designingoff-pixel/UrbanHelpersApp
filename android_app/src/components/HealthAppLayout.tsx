import React from "react";
import { View, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import SamsungBottomNav, { HealthTab } from "./SamsungBottomNav";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "@/context/ThemeContext";

interface Props {
  children: React.ReactNode;
  activeTab: HealthTab;
}

export default function HealthAppLayout({ children, activeTab }: Props) {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const handleTabPress = (tab: HealthTab) => {
    if (tab === activeTab) return;
    if (tab === "Home" || tab === "Service") navigation.navigate("ServicesDashboard");
    if (tab === "Health") navigation.navigate("HomeDashboard");
    if (tab === "Together") navigation.navigate("FamilyDashboard");
    if (tab === "Shop") navigation.navigate("Shop");
    if (tab === "Discover") navigation.navigate("Discover");
    if (tab === "Fitness") navigation.navigate("FitnessDashboard");
  };

  return (
    <View style={[s.container, { backgroundColor: colors.background }]}>
      <View style={[s.content, { paddingBottom: Math.max(insets.bottom, 12) + 74 }]}>
        {children}
      </View>
      <SamsungBottomNav activeTab={activeTab} onTabPress={handleTabPress} />
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
