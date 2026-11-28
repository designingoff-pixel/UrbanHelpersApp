import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Platform,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { WebView } from "react-native-webview";

interface OpenGymEmbeddedViewProps {
  navigation?: any;
}

const OPENGYM_LOCAL_URI = "file:///android_asset/opengym/index.html";
const OPENGYM_FALLBACK_URL = "https://opengym.ch/demo/";

export default function OpenGymEmbeddedView({ navigation }: OpenGymEmbeddedViewProps) {
  const webViewRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const [currentUri, setCurrentUri] = useState<string>(
    Platform.OS === "android" ? OPENGYM_LOCAL_URI : OPENGYM_FALLBACK_URL
  );
  const [hasError, setHasError] = useState(false);

  const handleBack = () => {
    if (navigation?.canGoBack && navigation.canGoBack()) {
      navigation.goBack();
    } else if (navigation?.navigate) {
      navigation.navigate("Home");
    }
  };

  const handleReload = () => {
    setLoading(true);
    setHasError(false);
    webViewRef.current?.reload();
  };

  const handleLoadError = () => {
    // If local asset failed (e.g. running in Expo Go without native build), fallback to online instance
    if (currentUri !== OPENGYM_FALLBACK_URL) {
      console.log("Local OpenGym asset failed, switching to live OpenGym fallback...");
      setCurrentUri(OPENGYM_FALLBACK_URL);
      setHasError(false);
      setLoading(true);
    } else {
      setHasError(true);
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <StatusBar barStyle="light-content" backgroundColor="#0c0e12" />

      {/* Top Navigation Bar */}
      <View style={styles.header}>
        <Pressable
          style={styles.backBtn}
          onPress={handleBack}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={24} color="#ffffff" />
          <Text style={styles.backBtnText}>Back</Text>
        </Pressable>

        <View style={styles.titleContainer}>
          <Text style={styles.title}>Fitness Hub</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>OpenGym</Text>
          </View>
        </View>

        <Pressable
          style={styles.actionBtn}
          onPress={handleReload}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="refresh" size={20} color="rgba(235, 235, 245, 0.7)" />
        </Pressable>
      </View>

      {/* Embedded OpenGym WebView */}
      <View style={styles.webviewContainer}>
        <WebView
          ref={webViewRef}
          source={{ uri: currentUri }}
          style={styles.webview}
          originWhitelist={["*"]}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          allowFileAccess={true}
          allowFileAccessFromFileURLs={true}
          allowUniversalAccessFromFileURLs={true}
          mixedContentMode="always"
          androidLayerType="hardware"
          cacheEnabled={true}
          startInLoadingState={true}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={handleLoadError}
          onHttpError={handleLoadError}
          renderLoading={() => (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="#30d158" />
              <Text style={styles.loadingText}>Opening Gym App...</Text>
            </View>
          )}
        />

        {hasError && (
          <View style={styles.errorOverlay}>
            <Ionicons name="alert-circle-outline" size={48} color="#ff453a" />
            <Text style={styles.errorTitle}>Unable to Load Fitness</Text>
            <Text style={styles.errorSub}>
              Please check your connection or tap below to reload.
            </Text>
            <Pressable style={styles.retryBtn} onPress={handleReload}>
              <Ionicons name="refresh" size={18} color="#000000" />
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#0c0e12",
  },
  header: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    backgroundColor: "#0c0e12",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingRight: 10,
    gap: 4,
  },
  backBtnText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  titleContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "700",
  },
  badge: {
    backgroundColor: "rgba(48, 209, 88, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(48, 209, 88, 0.35)",
  },
  badgeText: {
    color: "#30d158",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  actionBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
  },
  webviewContainer: {
    flex: 1,
    backgroundColor: "#0c0e12",
  },
  webview: {
    flex: 1,
    backgroundColor: "#0c0e12",
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#0c0e12",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    color: "rgba(235, 235, 245, 0.6)",
    fontSize: 14,
    fontWeight: "500",
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#0c0e12",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  errorTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "700",
    marginTop: 8,
  },
  errorSub: {
    color: "rgba(235, 235, 245, 0.6)",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 280,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#30d158",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 8,
    gap: 6,
  },
  retryBtnText: {
    color: "#000000",
    fontSize: 15,
    fontWeight: "700",
  },
});
