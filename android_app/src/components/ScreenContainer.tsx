import React from "react";
import { View, ViewProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@/context/ThemeContext";

type Props = ViewProps & {
  dark?: boolean;
  children: React.ReactNode;
};

/** Base wrapper every screen uses for consistent safe-area + background handling. */
export function ScreenContainer({ dark, style, children, ...rest }: Props) {
  const { isDark, colors } = useTheme();
  const resolvedDark = dark ?? isDark;

  return (
    <SafeAreaView
      className={resolvedDark ? "flex-1 bg-surface-dark" : "flex-1 bg-background-light"}
      style={[{ backgroundColor: colors.background }, style]}
      {...rest}
    >
      <View className="flex-1">{children}</View>
    </SafeAreaView>
  );
}
