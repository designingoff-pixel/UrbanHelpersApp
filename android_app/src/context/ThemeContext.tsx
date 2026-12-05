import React, { createContext, useContext, useEffect, useState } from "react";
import { StatusBar } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type ThemeMode = "dark" | "light";

export interface ThemeColors {
  isDark: boolean;
  background: string;
  surface: string;
  card: string;
  cardAlt: string;
  cardBorder: string;
  cardShadow: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  inputBg: string;
  inputBorder: string;
  primary: string;
  primaryDark: string;
  primaryTint: string;
  primaryBorder: string;
  accent: string;
  divider: string;
  navBg: string;
  navBorder: string;
  badgeBg: string;
  modalBg: string;
  error: string;
  errorBg: string;
  warning: string;
  warningBg: string;
  success: string;
  successBg: string;
  statusBar: "light" | "dark";
}

const darkColors: ThemeColors = {
  isDark: true,
  background: "#0c0e14",
  surface: "#141822",
  card: "#1a2130",
  cardAlt: "#222a3c",
  cardBorder: "rgba(255, 255, 255, 0.08)",
  cardShadow: "rgba(0, 0, 0, 0.5)",
  text: "#f8fafc",
  textSecondary: "#94a3b8",
  textMuted: "#64748b",
  inputBg: "rgba(255, 255, 255, 0.07)",
  inputBorder: "rgba(255, 255, 255, 0.12)",
  primary: "#10B981",
  primaryDark: "#059669",
  primaryTint: "rgba(16, 185, 129, 0.14)",
  primaryBorder: "rgba(16, 185, 129, 0.30)",
  accent: "#38bdf8",
  divider: "rgba(255, 255, 255, 0.08)",
  navBg: "#111622",
  navBorder: "rgba(255, 255, 255, 0.1)",
  badgeBg: "rgba(255, 255, 255, 0.12)",
  modalBg: "#141923",
  error: "#f87171",
  errorBg: "rgba(239, 68, 68, 0.16)",
  warning: "#fbbf24",
  warningBg: "rgba(245, 158, 11, 0.16)",
  success: "#34d399",
  successBg: "rgba(16, 185, 129, 0.16)",
  statusBar: "light",
};

const lightColors: ThemeColors = {
  isDark: false,
  background: "#F7F8F6",
  surface: "#FFFFFF",
  card: "#FFFFFF",
  cardAlt: "#F2F4F1",
  cardBorder: "#E9EDE9",
  cardShadow: "rgba(0, 0, 0, 0.06)",
  text: "#202520",
  textSecondary: "#5A625A",
  textMuted: "#858B85",
  inputBg: "#FFFFFF",
  inputBorder: "#E2E8E2",
  primary: "#059669",
  primaryDark: "#047857",
  primaryTint: "#ECFDF5",
  primaryBorder: "#A7F3D0",
  accent: "#0284c7",
  divider: "#E5EAE5",
  navBg: "#FFFFFF",
  navBorder: "#E5EAE5",
  badgeBg: "#E9EDE9",
  modalBg: "#FFFFFF",
  error: "#DC2626",
  errorBg: "#FEF2F2",
  warning: "#D97706",
  warningBg: "#FFFBEB",
  success: "#059669",
  successBg: "#ECFDF5",
  statusBar: "dark",
};

interface ThemeContextType {
  theme: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  setTheme: (mode: ThemeMode) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const THEME_STORAGE_KEY = "@urban_helpers_theme_mode_v1";

const ThemeContext = createContext<ThemeContextType>({
  theme: "dark",
  isDark: true,
  colors: darkColors,
  setTheme: async () => {},
  toggleTheme: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("dark");

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (saved === "light" || saved === "dark") {
          setThemeState(saved);
        }
      } catch (e) {
        console.log("Error loading theme preference:", e);
      }
    })();
  }, []);

  const setTheme = async (mode: ThemeMode) => {
    setThemeState(mode);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch (e) {
      console.log("Error saving theme:", e);
    }
  };

  const toggleTheme = async () => {
    const next = theme === "dark" ? "light" : "dark";
    await setTheme(next);
  };

  const colors = theme === "dark" ? darkColors : lightColors;

  useEffect(() => {
    StatusBar.setBarStyle(theme === "dark" ? "light-content" : "dark-content", true);
  }, [theme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === "dark",
        colors,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
