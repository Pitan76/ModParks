import Container from "@mui/material/Container";
import { setRequestLocale } from "next-intl/server";
import ProfileEditView from "./ProfileEditView";

interface ProfilePageProps {
  params: Promise<{ locale: string }>;
}

export default async function ProfilePage({ params }: ProfilePageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Container maxWidth="sm" sx={{ py: 5 }}>
      <ProfileEditView />
    </Container>
  );
}
