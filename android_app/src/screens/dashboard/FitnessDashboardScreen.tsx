import React, { Component, ErrorInfo, ReactNode, useState } from "react";
import { View, Text, StyleSheet, StatusBar, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "@/navigation/types";
import OpenGymView from "@/components/fitness/OpenGymView";

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class FitnessErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("FitnessScreen error boundary caught:", error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={ebStyles.container}>
          <StatusBar barStyle="light-content" backgroundColor="#000000" />
          <View style={ebStyles.card}>
            <View style={ebStyles.iconBox}>
              <Ionicons name="barbell" size={32} color="#30d158" />
            </View>
            <Text style={ebStyles.title}>Fitness Hub</Text>
            <Text style={ebStyles.subtitle}>
              Something went wrong loading fitness data. Please tap below to reload.
            </Text>
            <Pressable style={ebStyles.retryBtn} onPress={this.handleRetry}>
              <Ionicons name="refresh" size={18} color="#000000" />
              <Text style={ebStyles.retryBtnText}>Reload Fitness</Text>
            </Pressable>
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

const ebStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    backgroundColor: "#1c1c1e",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    maxWidth: 360,
    width: "100%",
    borderWidth: 1,
    borderColor: "#2c2c2e",
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(48, 209, 88, 0.15)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#ffffff",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: "rgba(235, 235, 245, 0.6)",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 20,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#30d158",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
  },
  retryBtnText: {
    color: "#000000",
    fontWeight: "700",
    fontSize: 15,
  },
});

type Props = NativeStackScreenProps<RootStackParamList, "FitnessDashboard">;

export default function FitnessDashboardScreen({ navigation }: Props) {
  const [remountKey, setRemountKey] = useState(0);

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />
      <FitnessErrorBoundary onReset={() => setRemountKey((k) => k + 1)}>
        <OpenGymView key={remountKey} navigation={navigation} />
      </FitnessErrorBoundary>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000",
  },
});
