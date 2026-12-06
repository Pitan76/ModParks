"use client";

import * as React from "react";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v14-appRouter";
import { getAppTheme } from "@/lib/theme";
import Cookies from "js-cookie";
import { usePathname, useSearchParams } from "next/navigation";
import { stripLocalePrefix } from "@/lib/i18n/localePath";
import { DEFAULT_THEME_TYPE, resolveThemeType, storeThemeType, type ThemeType } from "@/lib/themeType";

export const ColorModeContext = React.createContext({
  mode: "dark" as "light" | "dark",
  toggleColorMode: () => {},
  setColorMode: (mode: "light" | "dark") => {},
  themeType: DEFAULT_THEME_TYPE as ThemeType,
  isNewTheme: true,
  isPlainTheme: false,
  setThemeType: (theme: ThemeType) => {},
});

export function useColorMode() {
  return React.useContext(ColorModeContext);
}

interface ThemeRegistryProps {
  children: React.ReactNode;
}

type ColorMode = "light" | "dark";

const noSubscribe = () => () => {};

/** 保存した表示モード。書き出した HTML は Cookie を読めないため、HTML 生成時と hydration 時は既定の dark として扱う */
const readSavedMode = (): ColorMode => (Cookies.get("theme_mode") === "light" ? "light" : "dark");

function ThemeQueryChecker({ onThemeChange }: { onThemeChange: (theme: ThemeType) => void }) {
  const searchParams = useSearchParams();

  React.useEffect(() => {
    onThemeChange(resolveThemeType(searchParams?.get("theme")));
  }, [searchParams, onThemeChange]);

  return null;
}

export default function ThemeRegistry({ children }: ThemeRegistryProps) {
  const savedMode = React.useSyncExternalStore(noSubscribe, readSavedMode, () => "dark" as const);
  // 切り替えた後はその値を優先し、未操作なら保存値に従う
  const [pickedMode, setPickedMode] = React.useState<ColorMode | null>(null);
  const mode = pickedMode ?? savedMode;
  const [themeType, setThemeTypeState] = React.useState<ThemeType>(DEFAULT_THEME_TYPE);
  const pathname = usePathname();
  // 管理画面は作業効率を優先するため、Plain Theme の対象外とする
  const effectiveThemeType: ThemeType =
    themeType === "plain" && /^\/admin(\/|$)/.test(stripLocalePrefix(pathname ?? "")) ? "new" : themeType;

  // 初回マウント時にlocalStorageおよびURLを確認し、表示の切り替えラグを低減
  React.useEffect(() => {
    const themeParam = new URLSearchParams(window.location.search).get("theme");
    setThemeTypeState(resolveThemeType(themeParam));
  }, []);

  const colorMode = React.useMemo(
    () => ({
      mode,
      toggleColorMode: () => {
        const nextMode = mode === "light" ? "dark" : "light";
        setPickedMode(nextMode);
        Cookies.set("theme_mode", nextMode, { expires: 365, path: "/" });
      },
      setColorMode: (newMode: ColorMode) => {
        setPickedMode(newMode);
        Cookies.set("theme_mode", newMode, { expires: 365, path: "/" });
      },
      themeType,
      isNewTheme: effectiveThemeType !== "legacy",
      isPlainTheme: effectiveThemeType === "plain",
      setThemeType: (theme: ThemeType) => {
        setThemeTypeState(theme);
        storeThemeType(theme);
      },
    }),
    [mode, themeType, effectiveThemeType]
  );

  const theme = React.useMemo(() => getAppTheme(mode, effectiveThemeType), [mode, effectiveThemeType]);

  return (
    <ColorModeContext.Provider value={colorMode}>
      <AppRouterCacheProvider options={{ enableCssLayer: true }}>
        <ThemeProvider theme={theme}>
          <CssBaseline enableColorScheme />
          {children}
          <React.Suspense fallback={null}>
            <ThemeQueryChecker onThemeChange={setThemeTypeState} />
          </React.Suspense>
        </ThemeProvider>
      </AppRouterCacheProvider>
    </ColorModeContext.Provider>
  );
}
