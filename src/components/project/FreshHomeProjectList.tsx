"use client";

import { useLocale } from "next-intl";
import type { ComponentProps } from "react";
import type { ProjectListPage } from "@modparks/core/queries/projectList";
import { useAppData } from "@/lib/http/useAppData";
import HomeProjectList from "./HomeProjectList";

type Projects = ComponentProps<typeof HomeProjectList>["projects"];

/** 一覧の API は 10 件未満を返さないので、多めに取って表示する件数に切る */
const FETCH_LIMIT = 10;

/**
 * トップの一覧。ビルド時の一覧（initial）をそのまま HTML に出し、表示後に API の最新で差し替える
 * （再ビルドを待たずに、公開直後のものも並ぶように）。
 */
export default function FreshHomeProjectList({ initial, sort }: { initial: Projects; sort: "newest" | "updated" }) {
  const locale = useLocale();
  const state = useAppData<ProjectListPage>(`/api/app/lists/projects?sort=${sort}&limit=${FETCH_LIMIT}&locale=${encodeURIComponent(locale)}`);
  const projects = state.status === "ready" ? state.data.projects.slice(0, initial.length || 6) : initial;
  return <HomeProjectList projects={projects} />;
}
