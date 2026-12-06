"use client";

import { useState } from "react";
import { useRefreshData } from "@/lib/http/refreshData";
import { useTranslations } from "next-intl";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { deleteCommentAction, suspendUserFromReport, unpublishProject, updateReportStatus } from "@/lib/http/adminReportsApi";

/** 処理対象。通報の種類ごとに、取れる措置が 1 つ決まる */
export type ReportTarget =
  | { kind: "post"; id: string }
  | { kind: "comment"; id: string }
  | { kind: "user"; id: string }
  | null;

const TARGET_LABEL = { post: "unpublish", comment: "deleteComment", user: "suspendUser" } as const;

function runTargetAction(target: NonNullable<ReportTarget>) {
  if (target.kind === "post") return unpublishProject(target.id);
  if (target.kind === "comment") return deleteCommentAction(target.id);
  return suspendUserFromReport(target.id);
}

/**
 * 通報 1 件分の操作ボタン。以前はサーバーコンポーネントのフォームから Server Action を呼んでいた。
 * 一覧はサーバーで描いた値なので、操作のあとに読み直す。
 */
export default function ReportActions({ reportId, target }: { reportId: string; target: ReportTarget }) {
  const tAdmin = useTranslations("Admin");
  const refresh = useRefreshData();
  const [pending, setPending] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setPending(true);
    try {
      await action();
      refresh();
    } finally {
      setPending(false);
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1, alignItems: "flex-end" }}>
      <Button variant="outlined" size="small" color="success" disabled={pending} onClick={() => run(() => updateReportStatus(reportId, "resolved"))}>
        {tAdmin("reports.actions.resolve")}
      </Button>
      {target && (
        <Button variant="contained" size="small" color="error" disabled={pending} onClick={() => run(() => runTargetAction(target))}>
          {tAdmin(`reports.actions.${TARGET_LABEL[target.kind]}`)}
        </Button>
      )}
      <Button variant="text" size="small" color="inherit" disabled={pending} onClick={() => run(() => updateReportStatus(reportId, "dismissed"))}>
        {tAdmin("reports.actions.dismiss")}
      </Button>
    </Box>
  );
}
