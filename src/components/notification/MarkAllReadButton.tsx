"use client";

import * as React from "react";
import Button from "@mui/material/Button";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import { useTranslations } from "next-intl";
import { useRefreshData } from "@/lib/http/refreshData";
import { markAllNotificationsRead } from "@/lib/http/viewerApi";

export default function MarkAllReadButton() {
  const t = useTranslations("Notifications");
  const refresh = useRefreshData();
  const [pending, setPending] = React.useState(false);

  const handleClick = async () => {
    setPending(true);
    await markAllNotificationsRead();
    refresh();
    setPending(false);
  };

  return (
    <Button onClick={handleClick} disabled={pending} startIcon={<DoneAllIcon />} size="small">
      {t("markAllRead")}
    </Button>
  );
}
