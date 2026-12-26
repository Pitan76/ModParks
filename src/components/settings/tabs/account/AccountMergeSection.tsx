"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import FormTextField from "@/components/ui/form/FormTextField";
import MergePreviewList from "@/components/account/MergePreviewList";
import LinkConflictDialog from "./LinkConflictDialog";
import { issueMergeCode, mergeAccount, previewAccountMerge, type MergeError } from "@/lib/http/accountMergeApi";
import { useRefreshData } from "@/lib/http/refreshData";
import type { MergePreview } from "@modparks/core/account/merge/execute";

/** 統合される側で使う。ログイン中のアカウントを統合される側とするコードを発行する */
function MergeCodeIssuer() {
  const t = useTranslations("Settings.accountMerge");
  const [issued, setIssued] = useState<{ code: string; minutes: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleIssue = async () => {
    setPending(true);
    setFailed(false);
    await issueMergeCode()
      .then((res) => setIssued({ code: res.code, minutes: Math.round(res.expiresInSec / 60) }))
      .catch(() => setFailed(true))
      .finally(() => setPending(false));
  };

  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>{t("issueHeading")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t("issueDesc")}</Typography>
      {failed && <Alert severity="error" sx={{ mb: 1 }}>{t("errors.failed")}</Alert>}
      <Button variant="outlined" onClick={handleIssue} disabled={pending} sx={{ mb: 1 }}>{t("issueBtn")}</Button>
      {issued && (
        <Box>
          <FormTextField fullWidth size="small" value={issued.code} slotProps={{ input: { readOnly: true } }} onFocus={(e) => e.target.select()} />
          <Typography variant="caption" color="text.secondary">{t("issueExpires", { minutes: issued.minutes })}</Typography>
        </Box>
      )}
    </Box>
  );
}

/** 統合先で使う。コードを入力し、件数を確かめてから統合する */
function MergeCodeRedeemer() {
  const t = useTranslations("Settings.accountMerge");
  const refresh = useRefreshData();
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [message, setMessage] = useState<{ severity: "error" | "success"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  /** 結果がエラーならキーを翻訳して表示し、false を返す */
  const accept = <T extends object>(res: T | MergeError): res is Exclude<T, MergeError> => {
    if (!("error" in res)) return true;
    setMessage({ severity: "error", text: t(`errors.${res.error}`) });
    return false;
  };

  const run = async (task: () => Promise<void>) => {
    setPending(true);
    setMessage(null);
    // 未ログイン・サーバ障害などは例外で届く（処理した結果としての失敗はキーで返る）
    await task().catch(() => setMessage({ severity: "error", text: t("errors.failed") })).finally(() => setPending(false));
  };

  const handlePreview = () => run(async () => {
    const res = await previewAccountMerge(code);
    if (accept(res)) setPreview(res);
  });

  const handleMerge = () => run(async () => {
    if (!accept(await mergeAccount(code))) return;
    setMessage({ severity: "success", text: t("success") });
    setPreview(null);
    setCode("");
    refresh();
  });

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>{t("enterHeading")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t("enterDesc")}</Typography>
      {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
      <Box sx={{ display: "flex", gap: 2, mb: 2 }}>
        <FormTextField fullWidth size="small" label={t("codeLabel")} value={code} onChange={(e) => { setCode(e.target.value); setPreview(null); }} />
        <Button variant="outlined" onClick={handlePreview} disabled={pending || !code.trim()}>{t("previewBtn")}</Button>
      </Box>
      {preview && (
        <Box>
          <MergePreviewList preview={preview} namespace="Settings.accountMerge" />
          <Button variant="contained" color="error" onClick={handleMerge} disabled={pending} sx={{ mt: 2 }}>{t("mergeBtn")}</Button>
        </Box>
      )}
    </Box>
  );
}

/**
 * アカウント統合。統合される側でコードを発行し、統合先でログインし直してコードを入力する。
 * 両方にログインできることを確かめるため、片方の画面だけでは完結させない。
 */
export default function AccountMergeSection() {
  const t = useTranslations("Settings.accountMerge");
  return (
    <Box sx={{ mb: 4 }}>
      <Typography variant="h6" sx={{ mb: 1 }}>{t("title")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t("description")}</Typography>
      <MergeCodeIssuer />
      <MergeCodeRedeemer />
      <LinkConflictDialog />
    </Box>
  );
}
