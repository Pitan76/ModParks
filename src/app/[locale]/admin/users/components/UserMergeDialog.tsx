import { useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import MergePreviewList from "@/components/account/MergePreviewList";
import { mergeUser, previewUserMerge } from "@/lib/http/adminUsersApi";
import type { MergePreview } from "@modparks/core/account/merge/execute";
import type { User } from "../UsersClient";

interface UserMergeDialogProps {
  /** 統合される側。null なら閉じている */
  source: User | null;
  onClose: () => void;
  onMerged: () => void;
}

/** 管理者がユーザーを別のユーザーへ統合するダイアログ。件数を確かめてからでないと実行できない */
export default function UserMergeDialog({ source, onClose, onMerged }: UserMergeDialogProps) {
  const t = useTranslations("Admin.users.merge");
  const [into, setInto] = useState("");
  const [carryRole, setCarryRole] = useState(false);
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reset = () => { setInto(""); setCarryRole(false); setPreview(null); setError(null); };
  const close = () => { if (pending) return; reset(); onClose(); };

  /** 失敗はエラーキーで返る（実行は例外の文言として届く）ため、どちらも翻訳して表示する */
  const run = async (task: () => Promise<void>) => {
    setPending(true);
    setError(null);
    await task().catch((e: Error) => setError(t.has(`errors.${e.message}`) ? t(`errors.${e.message}`) : e.message)).finally(() => setPending(false));
  };

  const handlePreview = () => run(async () => {
    const res = await previewUserMerge(source!.id, into);
    if ("error" in res) throw new Error(res.error);
    setPreview(res);
  });

  const handleMerge = () => run(async () => {
    await mergeUser(source!.id, preview!.target.id, carryRole);
    reset();
    onMerged();
  });

  return (
    <Dialog open={!!source} onClose={close} maxWidth="sm" fullWidth>
      <DialogTitle>{t("title")}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2, mt: 1 }}>{t("description")}</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Box sx={{ display: "flex", gap: 2, mb: 2 }}>
          <TextField fullWidth size="small" label={t("targetLabel")} value={into} disabled={pending}
            onChange={(e) => { setInto(e.target.value); setPreview(null); }} />
          <Button variant="outlined" onClick={handlePreview} disabled={pending || !into.trim()}>{t("previewBtn")}</Button>
        </Box>
        {source?.role === "admin" && (
          <FormControlLabel sx={{ mb: 2 }} label={t("carryRole")}
            control={<Checkbox checked={carryRole} onChange={(e) => setCarryRole(e.target.checked)} disabled={pending} />} />
        )}
        {preview && <MergePreviewList preview={preview} namespace="Admin.users.merge" />}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={close} disabled={pending} color="inherit">{t("cancelBtn")}</Button>
        <Button onClick={handleMerge} disabled={pending || !preview} variant="contained" color="error">{t("mergeBtn")}</Button>
      </DialogActions>
    </Dialog>
  );
}
