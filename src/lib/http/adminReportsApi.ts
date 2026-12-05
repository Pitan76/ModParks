import { sendAdminAction } from "@/lib/http/adminApi";

/** 通報の処理のブラウザ側。以前の Server Action（lib/actions/report.ts）に対応する */
type Success = { success: boolean };
const id = (value: string) => encodeURIComponent(value);

export const updateReportStatus = (reportId: string, status: "resolved" | "dismissed", penalizeReporter = false) =>
  sendAdminAction<Success>(`/api/app/admin/reports/${id(reportId)}`, "PATCH", { status, penalizeReporter });

export const unpublishProject = (postId: string) => sendAdminAction<Success>(`/api/app/admin/posts/${id(postId)}/unpublish`, "POST");

export const deleteCommentAction = (commentId: string) => sendAdminAction<Success>(`/api/app/admin/comments/${id(commentId)}`, "DELETE");

export const suspendUserFromReport = (userId: string) => sendAdminAction<Success>(`/api/app/admin/users/${id(userId)}/suspend`, "POST");
