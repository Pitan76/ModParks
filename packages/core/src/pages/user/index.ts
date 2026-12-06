import * as forms from "./forms";
import { dashboardPage } from "./dashboard";
import * as manage from "./manage";
import { projectEditPage } from "./projectEdit";
import { oauthConsentPage } from "./oauthConsent";
import { profileEditPage } from "./profileEdit";

/** ページ名と表示データの対応。/api/app/pages/:page の :page になる */
export const USER_PAGES = {
  notifications: forms.notificationsPage,
  newProject: forms.newProjectPage,
  importProjects: forms.importProjectsPage,
  newIdea: forms.newIdeaPage,
  newVersion: forms.newVersionPage,
  dashboard: dashboardPage,
  manageProjects: manage.manageProjectsPage,
  manageIdeas: manage.manageIdeasPage,
  projectEdit: projectEditPage,
  oauthConsent: oauthConsentPage,
  profileEdit: profileEditPage,
};

export type UserPageName = keyof typeof USER_PAGES;
export type UserPageData<P extends UserPageName> = Awaited<ReturnType<(typeof USER_PAGES)[P]>>;
export type { UserPageContext } from "./context";

export const isUserPage = (p: string): p is UserPageName => Object.hasOwn(USER_PAGES, p);
