import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { WebView } from "react-native-webview";

interface OpenGymEmbeddedViewProps {
  navigation?: any;
}

const OPENGYM_URL = "https://opengym.ch/demo/";

// Injected CSS & JS to completely remove the boot logo animation, settings gear, and openGym branding
const INJECTED_REBRAND_SCRIPT = `
(function() {
  function applyStyles() {
    if (document.getElementById('urban-rebrand-style')) return;
    const style = document.createElement('style');
    style.id = 'urban-rebrand-style';
    style.innerHTML = \`
      /* Hide boot logo animation completely */
      #boot { display: none !important; opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; }
      /* Hide settings button / gear */
      button[data-tour="settings-gear"] { display: none !important; visibility: hidden !important; pointer-events: none !important; }
      /* Hide openGym brand mark and lockup logos */
      .brand-lockup, .brand-lockup-mark, .brand-lockup-open, .brand-lockup-gym { display: none !important; }
      /* Ensure clean dark theme matches */
      body, html { background-color: #0c0e12 !important; }
    \`;
    (document.head || document.documentElement).appendChild(style);
  }

  function rebrandText() {
    // Rebrand main header title
    const h1 = document.querySelector('.hdr h1');
    if (h1 && (h1.textContent.trim() === 'openGym' || h1.textContent.toLowerCase().includes('opengym'))) {
      h1.textContent = 'Fitness';
    }

    // Remove boot screen element if in DOM
    const bootEl = document.getElementById('boot');
    if (bootEl) {
      bootEl.remove();
    }

    // Hide any settings gear
    const gearBtn = document.querySelector('button[data-tour="settings-gear"]');
    if (gearBtn) {
      gearBtn.style.display = 'none';
    }

    // Replace any plain text node containing openGym
    const elements = document.querySelectorAll('h1, h2, h3, p, span');
    elements.forEach(function(el) {
      if (el.children.length === 0 && el.textContent && el.textContent.toLowerCase().includes('opengym')) {
        el.textContent = el.textContent.replace(/openGym/gi, 'Fitness');
      }
    });
  }

  applyStyles();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      applyStyles();
      rebrandText();
    });
  } else {
    rebrandText();
  }

  // Observe React route changes and dynamic updates
  const observer = new MutationObserver(function() {
    applyStyles();
    rebrandText();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
true;
`;

export default function OpenGymEmbeddedView({ navigation }: OpenGymEmbeddedViewProps) {
  const webViewRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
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
          <Text style={styles.title}>Fitness</Text>
        </View>

        <Pressable
          style={styles.actionBtn}
          onPress={handleReload}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="refresh" size={20} color="rgba(235, 235, 245, 0.7)" />
        </Pressable>
      </View>

      {/* Embedded Gym WebView */}
      <View style={styles.webviewContainer}>
        <WebView
          ref={webViewRef}
          source={{ uri: OPENGYM_URL }}
          style={styles.webview}
          originWhitelist={["*"]}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          mixedContentMode="always"
          androidLayerType="hardware"
          cacheEnabled={true}
          startInLoadingState={true}
          injectedJavaScriptBeforeContentLoaded={INJECTED_REBRAND_SCRIPT}
          injectedJavaScript={INJECTED_REBRAND_SCRIPT}
          onLoadStart={() => {
            setLoading(true);
            setHasError(false);
          }}
          onLoadEnd={() => setLoading(false)}
          onError={() => {
            setHasError(true);
            setLoading(false);
          }}
          onHttpError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            if (nativeEvent.statusCode >= 400) {
              setHasError(true);
              setLoading(false);
            }
          }}
          renderError={() => (
            <View style={styles.errorOverlay}>
              <Ionicons name="wifi-outline" size={44} color="#ff453a" />
              <Text style={styles.errorTitle}>Connection Error</Text>
              <Text style={styles.errorSub}>
                Please check your internet connection to access fitness routines.
              </Text>
              <Pressable style={styles.retryBtn} onPress={handleReload}>
                <Ionicons name="refresh" size={18} color="#000000" />
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          )}
          renderLoading={() => (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="#30d158" />
              <Text style={styles.loadingText}>Loading Fitness...</Text>
            </View>
          )}
        />

        {hasError && (
          <View style={styles.errorOverlay}>
            <Ionicons name="wifi-outline" size={44} color="#ff453a" />
            <Text style={styles.errorTitle}>Connection Error</Text>
            <Text style={styles.errorSub}>
              Please check your internet connection to access fitness routines.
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
  },
  title: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "700",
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
