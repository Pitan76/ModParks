"use client";

import { useTranslations } from "next-intl";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Breadcrumb from "@/components/ui/Breadcrumb";
import AddIcon from "@mui/icons-material/Add";
import LinkButton from "@/components/ui/LinkButton";
import BatchProjectOperationsClient from "@/components/project/BatchProjectOperationsClientLazy";
import PaginationControls from "@/components/ui/PaginationControls";
import UserPageData from "@/components/pages/UserPageData";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function ManageProjectsView() {
  const tProject = useTranslations("Project");
  const tCommon = useTranslations("Common");
  return (
    <Container maxWidth="lg" sx={{ pt: 1, pb: 3, px: { xs: 2, sm: 3 } }}>
      <Breadcrumb
        items={[
          { label: tCommon("projects"), href: "/projects" },
          { label: tProject("manageTitle") },
        ]}
      />

      <Box sx={{ mb: 4, display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "stretch", sm: "center" }, justifyContent: "space-between", gap: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 800, fontSize: { xs: "1.6rem", sm: "2.125rem" } }}>
            {tProject("manageTitle")}
          </Typography>
        </Box>

        <Box sx={{ display: "flex", gap: { xs: 1, sm: 2 }, flexShrink: 0, flexWrap: "wrap" }}>
          <LinkButton
            href="/projects/import"
            variant="outlined"
            sx={{ flex: { xs: 1, sm: "none" }, whiteSpace: "nowrap" }}
          >
            {tProject("batchImport")}
          </LinkButton>
          <LinkButton
            href="/projects/new"
            variant="contained"
            startIcon={<AddIcon />}
            sx={{ flex: { xs: 1, sm: "none" }, whiteSpace: "nowrap" }}
          >
            {tProject("newProject")}
          </LinkButton>
        </Box>
      </Box>

      <UserPageData page="manageProjects">
        {(d) => (
          <>
            <BatchProjectOperationsClient projects={d.projects} availablePlatforms={d.availablePlatforms} />
            {d.totalCount > 0 && <PaginationControls totalCount={d.totalCount} currentPage={d.page} currentLimit={d.limit} sx={{ mt: 3 }} />}
          </>
        )}
      </UserPageData>
    </Container>
  );
}
