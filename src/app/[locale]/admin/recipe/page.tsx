import RecipeAdminClient from "./RecipeAdminClientLazy";

/** 管理者かどうかはレイアウト（RequireAdmin）が確かめる */
export default function Page() {
  return <RecipeAdminClient />;
}
