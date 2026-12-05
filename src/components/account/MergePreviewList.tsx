"use client";

import { useTranslations } from "next-intl";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import type { MergePreview } from "@modparks/core/account/merge/execute";

/** 利用者用と管理者用で、同じキーの組を持つネームスペース */
export type MergeMessagesNamespace = "Settings.accountMerge" | "Admin.users.merge";

const label = (u: MergePreview["source"]) => (u.username ? `@${u.username}` : u.id) + (u.email ? ` (${u.email})` : "");

/** 統合の実行前に、どちらからどちらへ何件引き継ぐかを示す */
export default function MergePreviewList({ preview, namespace }: { preview: MergePreview; namespace: MergeMessagesNamespace }) {
  const t = useTranslations(namespace);
  const entries = Object.entries(preview.counts).sort((a, b) => b[1] - a[1]);

  return (
    <Box>
      <Typography variant="body2">{t("previewSource", { user: label(preview.source) })}</Typography>
      <Typography variant="body2" sx={{ mb: 2 }}>{t("previewTarget", { user: label(preview.target) })}</Typography>
      {entries.length === 0
        ? <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t("previewEmpty")}</Typography>
        : (
          <Box component="ul" sx={{ m: 0, mb: 2, pl: 3 }}>
            {entries.map(([table, count]) => (
              <Typography component="li" variant="body2" key={table}>
                <Box component="code" sx={{ fontFamily: "monospace" }}>{table}</Box>: {t("previewCount", { count })}
              </Typography>
            ))}
          </Box>
        )}
      <Alert severity="warning">{t("irreversible")}</Alert>
    </Box>
  );
}
