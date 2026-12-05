"use client";

import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import { useTranslations } from "next-intl";
import type { SettingsSectionData, SettingsSectionName } from "@modparks/core/settings/sections";
import { useAppData } from "@/lib/http/useAppData";
import PageLoading from "@/components/ui/PageLoading";
import SettingsSection from "@/components/settings/SettingsSection";

/**
 * 設定の 1 セクションの表示データを API から取り、揃ってから中身を描く。
 * 見出しはデータを待たずに出す（どの画面かが先に分かるように）。
 */
export default function SectionData<S extends SettingsSectionName>({ section, title, children }: {
  section: S;
  title: string;
  children: (data: SettingsSectionData<S>) => ReactNode;
}) {
  const t = useTranslations("Common");
  const state = useAppData<SettingsSectionData<S>>(`/api/app/settings/sections/${section}`);

  return (
    <SettingsSection title={title}>
      {state.status === "loading" && <PageLoading />}
      {state.status === "error" && <Alert severity="error">{t("errorOccurred")}</Alert>}
      {state.status === "ready" && children(state.data)}
    </SettingsSection>
  );
}
