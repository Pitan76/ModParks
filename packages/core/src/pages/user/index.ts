import * as forms from "./forms";

/** ページ名と表示データの対応。/api/app/pages/:page の :page になる */
export const USER_PAGES = {
  notifications: forms.notificationsPage,
  newProject: forms.newProjectPage,
  importProjects: forms.importProjectsPage,
  newIdea: forms.newIdeaPage,
  newVersion: forms.newVersionPage,
};

export type UserPageName = keyof typeof USER_PAGES;
export type UserPageData<P extends UserPageName> = Awaited<ReturnType<(typeof USER_PAGES)[P]>>;
export type { UserPageContext } from "./context";

export const isUserPage = (p: string): p is UserPageName => Object.hasOwn(USER_PAGES, p);
