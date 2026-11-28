import React from "react";
import { View, StyleSheet, StatusBar } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "@/navigation/types";
import OpenGymEmbeddedView from "@/components/fitness/OpenGymEmbeddedView";

type Props = NativeStackScreenProps<RootStackParamList, "FitnessDashboard">;

export default function FitnessDashboardScreen({ navigation }: Props) {
  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0c0e12" />
      <OpenGymEmbeddedView navigation={navigation} />
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0c0e12",
  },
});
