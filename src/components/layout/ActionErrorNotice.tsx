"use client";

import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import { useTranslations } from "next-intl";
import { AppActionError } from "@/lib/http/appApi";

/**
 * 保存・投稿などの失敗（権限なし・機能停止・サーバの障害）のうち、画面で受けなかったものを知らせる。
 * 呼び出し側は多く、受け忘れると何も表示されないまま終わるため、最後にまとめて受ける。
 */
export default function ActionErrorNotice() {
  const t = useTranslations("Common");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => { if (e.reason instanceof AppActionError) setOpen(true); };
    window.addEventListener("unhandledrejection", onRejection);
    return () => window.removeEventListener("unhandledrejection", onRejection);
  }, []);

  return (
    <Snackbar open={open} autoHideDuration={6000} onClose={() => setOpen(false)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
      <Alert severity="error" onClose={() => setOpen(false)}>{t("errorOccurred")}</Alert>
    </Snackbar>
  );
}
