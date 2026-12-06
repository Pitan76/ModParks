"use client";

import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import { useTranslations } from "next-intl";
import SettingsLink from "@/components/ui/SettingsLink";
import NotificationList from "@/components/notification/NotificationListLazy";
import MarkAllReadButton from "@/components/notification/MarkAllReadButton";
import PaginationControls from "@/components/ui/PaginationControls";
import UserPageData from "@/components/pages/UserPageData";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function NotificationsView() {
  const t = useTranslations("Notifications");
  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <UserPageData page="notifications">
        {(d) => (
          <>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{t("title")}</Typography>
              <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                {d.totalCount > 0 && <MarkAllReadButton />}
                <SettingsLink href="/settings/notifications" label={t("settingsLink")} />
              </Box>
            </Box>
            {d.items.length === 0
              ? <Box sx={{ py: 6, textAlign: "center" }}><Typography color="text.secondary">{t("empty")}</Typography></Box>
              : <NotificationList items={d.items} />}
            <PaginationControls totalCount={d.totalCount} currentPage={d.page} currentLimit={d.limit} />
          </>
        )}
      </UserPageData>
    </Container>
  );
}
