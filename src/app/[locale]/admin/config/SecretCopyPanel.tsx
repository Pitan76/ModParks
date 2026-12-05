"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import { COPYABLE_TO_API, type CopyOutcome } from "@modparks/core/admin/copySecrets";
import { copySecretsToApi } from "@/lib/actions/admin/copySecretsToApi";

const SEVERITY = { copied: "success", missing: "info", failed: "error" } as const;

/**
 * 1回の Server Action で扱う件数。まとめて送るとメイン Worker の CPU 上限を超えて処理が打ち切られるため、少数ずつ送る。
 */
const BATCH_SIZE = 2;

/**
 * 選んだ名前を少数ずつ順に写し、結果を積み上げて表示する。
 * TOTP は 30 秒ごとに変わるので、途中で失効した場合はそこまでの結果を残してエラーを返す。
 */
async function copyInBatches(names: string[], totp: string, show: (o: CopyOutcome[]) => void): Promise<string | null> {
  const done: CopyOutcome[] = [];
  for (let i = 0; i < names.length; i += BATCH_SIZE) {
    const result = await copySecretsToApi(names.slice(i, i + BATCH_SIZE), totp);
    if ("error" in result) return result.error;
    done.push(...result.outcomes);
    show([...done]);
  }
  return null;
}

/**
 * 【移行用】メイン Worker のシークレットを modparks-api へ写す。値は画面に一切出さない。
 */
export default function SecretCopyPanel() {
  const t = useTranslations("Admin.config");
  const [selected, setSelected] = useState<Set<string>>(new Set(COPYABLE_TO_API));
  const [totp, setTotp] = useState("");
  const [outcomes, setOutcomes] = useState<CopyOutcome[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggle = (name: string) => {
    const next = new Set(selected);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setSelected(next);
  };

  const handleCopy = () => {
    setError(null);
    setOutcomes(null);
    startTransition(async () => {
      const result = await copyInBatches(Array.from(selected), totp, setOutcomes);
      setTotp("");
      if (result) setError(result);
    });
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, mt: 3 }}>
      <Typography variant="h6" sx={{ mb: 1 }}>{t("secretCopy.title")}</Typography>
      <Alert severity="info" sx={{ mb: 2 }}>{t("secretCopy.desc")}</Alert>
      <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 2, mb: 2 }}>
        {COPYABLE_TO_API.map((name) => (
          <FormControlLabel key={name} label={name} control={<Checkbox size="small" checked={selected.has(name)} onChange={() => toggle(name)} />} />
        ))}
      </Box>
      <Box sx={{ display: "flex", gap: 2, alignItems: "flex-start" }}>
        <TextField label={t("totpCode")} helperText={t("totpHelp")} value={totp} onChange={(e) => setTotp(e.target.value)} size="small" autoComplete="one-time-code" />
        <Button variant="contained" onClick={handleCopy} disabled={isPending || !totp || selected.size === 0}>
          {t("secretCopy.submit")}
        </Button>
      </Box>
      {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      {outcomes && (
        <Box sx={{ mt: 2, display: "flex", flexDirection: "column", gap: 1 }}>
          {outcomes.map((o) => (
            <Alert key={o.name} severity={SEVERITY[o.status]}>{o.name}: {t(`secretCopy.${o.status}`)}</Alert>
          ))}
        </Box>
      )}
    </Paper>
  );
}
