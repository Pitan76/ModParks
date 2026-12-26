"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { signIn } from "next-auth/react";
import { updateIntegrations, disconnectGitHub, disconnectGoogle, toggleGithubVisibility } from "@/lib/http/settingsApi";
import { useRefreshData } from "@/lib/http/refreshData";
import CurseForgeVerify from "./CurseForgeVerify";
import GithubAppSection from "../GithubAppSection";
import ChreeIdSection from "../ChreeIdSection";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import Divider from "@mui/material/Divider";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import { useFlashMessage } from "@/lib/hooks/useFlashMessage";
import { useDirtyForm } from "@/lib/hooks/useDirtyForm";
import StickySaveBar from "@/components/ui/StickySaveBar";

interface IntegrationTabProps {
  modrinthApiKey: string;
  curseforgeProjectId: string;
  curseforgeVerified: boolean;
  curseforgeVerifyCode: string;
  curseforgeUploadApiToken: string;
  isGitHubConnected: boolean;
  isGoogleConnected: boolean;
  /** ChreeID の発行が使えるサーバーか */
  /** 未設定なら null */
  chreeIdUrl: string | null;
  isChreeIdConnected: boolean;
  showGithubLinkInitial: boolean;
  /** GitHub App のインストール先アカウント名 */
  githubAppAccounts: string[];
  /** GitHub App 未設定のサーバーでは null */
  githubAppInstallUrl: string | null;
}

export default function IntegrationTab({ modrinthApiKey, curseforgeProjectId, curseforgeVerified, curseforgeVerifyCode, curseforgeUploadApiToken, isGitHubConnected, isGoogleConnected, chreeIdUrl, isChreeIdConnected, showGithubLinkInitial, githubAppAccounts, githubAppInstallUrl }: IntegrationTabProps) {
  const t = useTranslations("Settings");
  const tCommon = useTranslations("Common");
  const { message, flash } = useFlashMessage();

  const form = useDirtyForm({ modrinthKey: modrinthApiKey || "", curseforgeUploadToken: curseforgeUploadApiToken || "" }, async (values) => {
    await updateIntegrations(values.modrinthKey, values.curseforgeUploadToken);
    flash("success", tCommon("saved"));
  });
  const modrinthKey = form.values.modrinthKey;
  const curseforgeUploadToken = form.values.curseforgeUploadToken;

  const [githubMsg, setGithubMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [googleMsg, setGoogleMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showGithubLink, setShowGithubLink] = useState(showGithubLinkInitial);

  /** 連携解除アクションのエラーコードを表示用メッセージに変換する */
  function describeDisconnectError(code: string) {
    if (code === "LAST_LOGIN_METHOD") return t("oauth.errorLastLoginMethod");
    return t("oauth.errorDisconnect");
  }

  // 連携状態はサーバーから渡されるので、解除後は取り直す（Server Action の頃は自動で取り直されていた）
  const refresh = useRefreshData();

  const handleDisconnect = async () => {
    const res = await disconnectGitHub();
    setGithubMsg(res.error
      ? { type: "error", text: describeDisconnectError(res.error) }
      : { type: "success", text: t("github.successDisconnect") });
    if (!res.error) refresh();
    setTimeout(() => setGithubMsg(null), 5000);
  };

  const handleDisconnectGoogle = async () => {
    const res = await disconnectGoogle();
    setGoogleMsg(res.error
      ? { type: "error", text: describeDisconnectError(res.error) }
      : { type: "success", text: t("google.successDisconnect") });
    if (!res.error) refresh();
    setTimeout(() => setGoogleMsg(null), 5000);
  };

  const handleToggleGithubVisibility = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.checked;
    setShowGithubLink(val);
    await toggleGithubVisibility(val);
    setGithubMsg({ type: "success", text: val ? t("github.successShow") : t("github.successHide") });
    setTimeout(() => setGithubMsg(null), 3000);
  };

  return (
    <Box>
      <Box sx={{ p: "2px" }}>
        {message && <Alert severity={message.type} sx={{ mb: 3 }}>{message.text}</Alert>}

        <Typography variant="h6" sx={{ mb: 1 }}>{t("integration.modrinth")}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t("integration.modrinthDesc")}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t.rich("integration.modrinthKeyHelp", {
            link: (chunks) => <a href="https://modrinth.com/settings/pats" target="_blank" rel="noopener noreferrer" style={{ color: "#1976d2", textDecoration: "underline" }}>{chunks}</a>,
          })}
        </Typography>
        <TextField fullWidth label="Modrinth API Key" size="small" type="password" value={modrinthKey} onChange={(e) => form.setField("modrinthKey", e.target.value)} sx={{ mb: 3, maxWidth: 400 }} />
      </Box>

      <Divider sx={{ my: 4 }} />

      <Typography variant="h6" sx={{ mb: 1 }}>{t("integration.curseforge")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t("integration.curseforgeDesc")}</Typography>
      <CurseForgeVerify projectId={curseforgeProjectId} verified={curseforgeVerified} pendingCode={curseforgeVerifyCode} />

      <Typography variant="body2" color="text.secondary" sx={{ mb: 1, mt: 3 }}>{t("integration.curseforgeUploadTokenDesc")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        <a href="https://authors-old.curseforge.com/account/api-tokens" target="_blank" rel="noopener noreferrer" style={{ color: "#1976d2", textDecoration: "underline" }}>{t("integration.curseforgeUploadTokenLink")}</a>
      </Typography>
      <TextField fullWidth label={t("integration.curseforgeUploadTokenLabel")} size="small" type="password" value={curseforgeUploadToken} onChange={(e) => form.setField("curseforgeUploadToken", e.target.value)} sx={{ mb: 3, maxWidth: 400 }} />

      <Divider sx={{ my: 4 }} />

      <Typography variant="h6" sx={{ mb: 1 }}>{t("github.title")}</Typography>
      {githubMsg && <Alert severity={githubMsg.type} sx={{ mb: 3 }}>{githubMsg.text}</Alert>}
      <Typography variant="body1" sx={{ mb: 3 }}>
        {t("github.status")}: <strong>{isGitHubConnected ? t("github.connected") : t("github.disconnected")}</strong>
      </Typography>
      {isGitHubConnected ? (
        <Box>
          <Button variant="outlined" color="error" onClick={handleDisconnect} sx={{ mb: 3, display: "block" }}>{t("github.disconnect")}</Button>
          <FormControlLabel control={<Switch checked={showGithubLink} onChange={handleToggleGithubVisibility} />} label={t("github.showLink")} />
        </Box>
      ) : (
        <Button variant="contained" onClick={() => signIn("github")}>{t("github.connect")}</Button>
      )}

      <Divider sx={{ my: 4 }} />

      <GithubAppSection installedAccounts={githubAppAccounts} installUrl={githubAppInstallUrl} />

      <Divider sx={{ my: 4 }} />

      <Typography variant="h6" sx={{ mb: 1 }}>{t("google.title")}</Typography>
      {googleMsg && <Alert severity={googleMsg.type} sx={{ mb: 3 }}>{googleMsg.text}</Alert>}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t("google.desc")}</Typography>
      <Typography variant="body1" sx={{ mb: 3 }}>
        {t("google.status")}: <strong>{isGoogleConnected ? t("google.connected") : t("google.disconnected")}</strong>
      </Typography>
      {isGoogleConnected ? (
        <Button variant="outlined" color="error" onClick={handleDisconnectGoogle}>{t("google.disconnect")}</Button>
      ) : (
        <Button variant="contained" onClick={() => signIn("google")}>{t("google.connect")}</Button>
      )}

      {chreeIdUrl && (
        <>
          <Divider sx={{ my: 4 }} />
          <ChreeIdSection isConnected={isChreeIdConnected} chreeIdUrl={chreeIdUrl} />
        </>
      )}

      <StickySaveBar open={form.dirty} saving={form.saving} onSave={form.submit} onDiscard={form.reset} />
    </Box>
  );
}
