import GuestOnly from "@/components/auth/GuestOnly";

/** ログイン済みのユーザーがゲスト専用画面を開けないようにするためだけのレイアウト */
export default function GuestOnlyLayout({ children }: { children: React.ReactNode }) {
  return <GuestOnly>{children}</GuestOnly>;
}
