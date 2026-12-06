"use client";

import { errorMessageOf } from "@/lib/errors/staleAction";
import { useState } from "react";
import { useRefreshData } from "@/lib/http/refreshData";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import IconButton from "@mui/material/IconButton";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import DownloadIcon from "@mui/icons-material/Download";
import { Link } from "@/lib/i18n/routing";
import { buildSilentDownloadUrl } from "@modparks/core/utils/downloadUrl";
import { adminDeleteProject } from "@/lib/http/adminContentApi";
import TypedConfirmDialog from "@/components/ui/TypedConfirmDialog";
import { tableContainerSx, tableHeadSx, tableRootSx, TABLE_MIN_WIDTH } from "@/components/ui/tableStyles";
import LinkIconButton from "@/components/ui/LinkIconButton";

interface AdminProject {
  id: string;
  name: string;
  slug: string;
  createdAt: Date | number;
  authorUsername: string | null;
  authorDisplayName: string | null;
}

export default function ProjectsClient({ projects }: { projects: AdminProject[] }) {
  const refresh = useRefreshData();
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminProject | null>(null);
  const [pending, setPending] = useState(false);

  const handleDeleteProject = async () => {
    if (!deleteTarget) return;
    setPending(true);
    try {
      await adminDeleteProject(deleteTarget.id);
      refresh();
      setMsg({ type: "success", text: "Project successfully deleted" });
      setDeleteTarget(null);
    } catch (err) {
      setMsg({ type: "error", text: errorMessageOf(err) });
    } finally {
      setPending(false);
      setTimeout(() => setMsg(null), 3000);
    }
  };

  return (
    <Box>
      {msg && <Alert severity={msg.type} sx={{ mb: 2 }}>{msg.text}</Alert>}
      <TableContainer component={Paper} sx={tableContainerSx}>
        <Table size="small" sx={[tableRootSx, { minWidth: TABLE_MIN_WIDTH }]}>
          <TableHead sx={tableHeadSx}>
            <TableRow>
              <TableCell>Project Name</TableCell>
              <TableCell>Slug</TableCell>
              <TableCell>Author</TableCell>
              <TableCell>Created</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {projects.map((project) => {
              const createdDate = new Date(typeof project.createdAt === "number" ? project.createdAt * 1000 : project.createdAt);
              return (
                <TableRow key={project.id} hover>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: "bold" }}>
                      {project.name}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {project.slug}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Link href={`/profile/${project.authorUsername}`} style={{ textDecoration: "none", color: "inherit" }}>
                      <Typography variant="body2" sx={{ "&:hover": { textDecoration: "underline" } }}>
                        {project.authorDisplayName || project.authorUsername}
                      </Typography>
                    </Link>
                  </TableCell>
                  <TableCell>{createdDate.toLocaleDateString()}</TableCell>
                  <TableCell align="right">
                    <LinkIconButton href={`/projects/${project.slug}/edit`} color="secondary" title="Manage Project">
                      <EditIcon fontSize="small" />
                    </LinkIconButton>
                    <LinkIconButton href={`/projects/${project.slug}`} color="primary" title="View Project">
                      <OpenInNewIcon fontSize="small" />
                    </LinkIconButton>
                    <IconButton
                      component="a"
                      href={buildSilentDownloadUrl(project.slug)}
                      target="_blank"
                      rel="noopener"
                      color="inherit"
                      title="Silent Download (latest version, not counted)"
                    >
                      <DownloadIcon fontSize="small" />
                    </IconButton>
                    <IconButton color="error" onClick={() => setDeleteTarget(project)} title="Delete Project">
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              );
            })}
            {projects.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 3 }}>
                  <Typography color="text.secondary">No projects found.</Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <TypedConfirmDialog
        open={!!deleteTarget}
        onClose={() => !pending && setDeleteTarget(null)}
        onConfirm={handleDeleteProject}
        title="Delete Project"
        description={<>Are you sure you want to completely delete the project <strong>{deleteTarget?.name}</strong>? This action cannot be undone and will delete all associated versions and files.</>}
        expectedValue={deleteTarget?.slug || ""}
        expectedValueLabel="Please type the project slug to confirm:"
        pending={pending}
      />
    </Box>
  );
}
