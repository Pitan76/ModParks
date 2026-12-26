"use client";

import { useEffect, useState } from "react";
import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { useTranslations } from "next-intl";
import { signOut } from "next-auth/react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import Typography from "@mui/material/Typography";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import FormControlLabel from "@mui/material/FormControlLabel";
import MergePreviewList from "@/components/account/MergePreviewList";
import { mergeLinkConflict, previewLinkConflictMerge, type KeepSide, type MergeError } from "@/lib/http/accountMergeApi";
import { usePathname, useRouter } from "@/lib/i18n/routing";
import { useRefreshData } from "@/lib/http/refreshData";
import type { MergePreview } from "@modparks/core/account/merge/execute";

/** core の LINK_CONFLICT_PARAM と揃える（core の Auth.js 部品を画面に読み込まないため値を写している） */
const PARAM = "linkConflict";

type Choice = "separate" | KeepSide;

/** 案内の状態と操作。開いた時点で「今のアカウントを残す」向きの内容を取り、相手のアカウント名を見せる */
function useLinkConflictMerge(token: string | null) {
  const tMerge = useTranslations("Settings.accountMerge");
  const router = useRouter();
  const refresh = useRefreshData();
  const pathname = usePathname();
  const [choice, setChoice] = useState<Choice>("separate");
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const close = () => router.replace(pathname);
  const showError = (res: MergeError) => setError(tMerge(`errors.${res.error}`));

  /** 未ログイン・障害などの例外は共通の文言にする（処理した結果としての失敗はキーで返る） */
  const run = async (task: () => Promise<void>) => {
    setPending(true);
    setError(null);
    await task().catch(() => setError(tMerge("errors.failed"))).finally(() => setPending(false));
  };

  const load = (keep: KeepSide) => run(async () => {
    const res = await previewLinkConflictMerge(token!, keep);
    if ("error" in res) return showError(res as MergeError);
    setPreview(res);
  });

  useEffect(() => { if (token) load("current"); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleChoice = (next: Choice) => {
    setChoice(next);
    if (next !== "separate") load(next);
  };

  const handleMerge = () => run(async () => {
    const keep = choice as KeepSide;
    const res = await mergeLinkConflict(token!, keep);
    if ("error" in res) return showError(res);
    // 今のアカウントを畳んだので、そのセッションはもう使えない。残した側で入り直してもらう
    if (keep === "other") return void signOut({ callbackUrl: "/login" });
    close();
    refresh();
  });

  return { choice, preview, error, pending, close, handleChoice, handleMerge };
}

const handle = (u: { username: string | null } | null | undefined) => (u?.username ? `@${u.username}` : "");

/**
 * ログイン中に、別のアカウントで使われている外部アカウントを連携しようとしたときの案内。
 * 複数のアカウントを使い分けたい人もいるので、既定は「統合しない」にして、統合は選んだときだけ行う。
 */
export default function LinkConflictDialog() {
  const t = useTranslations("Settings.accountMerge.link");
  const tMerge = useTranslations("Settings.accountMerge");
  const token = useLocationSearch().get(PARAM);
  const { choice, preview, error, pending, close, handleChoice, handleMerge } = useLinkConflictMerge(token);

  if (!token) return null;
  // プレビューの向きは選択で入れ替わる（今のアカウントを残すなら相手が統合される側）
  const other = choice === "other" ? preview?.target : preview?.source;
  const current = choice === "other" ? preview?.source : preview?.target;

  return (
    <Dialog open onClose={() => !pending && close()} maxWidth="sm" fullWidth>
      <DialogTitle>{t("title")}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Typography variant="body2" sx={{ mb: 2, mt: 1 }}>{t("description", { other: handle(other) })}</Typography>
        <RadioGroup value={choice} onChange={(e) => handleChoice(e.target.value as Choice)} sx={{ mb: 2 }}>
          <FormControlLabel value="separate" control={<Radio />} label={t("separate")} disabled={pending} />
          <FormControlLabel value="current" control={<Radio />} label={t("keepCurrent", { user: handle(current) })} disabled={pending} />
          <FormControlLabel value="other" control={<Radio />} label={t("keepOther", { user: handle(other) })} disabled={pending} />
        </RadioGroup>
        {choice === "other" && <Alert severity="info" sx={{ mb: 2 }}>{t("keepOtherNote")}</Alert>}
        {choice !== "separate" && preview && <MergePreviewList preview={preview} namespace="Settings.accountMerge" />}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={close} disabled={pending} color="inherit">{t("close")}</Button>
        <Button onClick={handleMerge} disabled={pending || choice === "separate" || !preview} variant="contained" color="error">{tMerge("mergeBtn")}</Button>
      </DialogActions>
    </Dialog>
  );
}
