import React from "react";
import { View, StyleSheet, StatusBar } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "@/navigation/types";
import OpenGymEmbeddedView from "@/components/fitness/OpenGymEmbeddedView";
import { useTheme } from "@/context/ThemeContext";

type Props = NativeStackScreenProps<RootStackParamList, "FitnessDashboard">;

export default function FitnessDashboardScreen({ navigation }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={colors.statusBar === "light" ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      <OpenGymEmbeddedView navigation={navigation} />
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
  },
});
