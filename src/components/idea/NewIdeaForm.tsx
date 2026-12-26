"use client";

import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import { useState } from "react";
import type { SyntheticEvent } from "react";
import { useRouter } from "@/lib/i18n/routing";
import { createIdea } from "@/lib/http/ideaApi";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import LinkButton from "@/components/ui/LinkButton";
import SettingsLink from "@/components/ui/SettingsLink";
import { useTranslations } from "next-intl";
import TagAutocomplete from "@/components/project/TagAutocomplete";
import McVersionAutocomplete from "@/components/project/McVersionAutocomplete";
import LoaderAutocomplete from "@/components/project/LoaderAutocomplete";

interface OptionItem {
  slug: string;
  name: string;
}

interface NewIdeaFormProps {
  defaultVisibility?: string;
  defaultBodyFormat?: string;
  availableTags?: OptionItem[];
  availablePlatforms?: OptionItem[];
}

export default function NewIdeaForm({
  defaultVisibility = "public",
  defaultBodyFormat = "markdown",
  availableTags = [],
  availablePlatforms = [],
}: NewIdeaFormProps) {
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const tIdea = useTranslations("Idea");
  const tSettings = useTranslations("Settings");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ [key: string]: string[] } | null>(null);

  const [tags, setTags] = useState<string[]>([]);
  const [mcVersions, setMcVersions] = useState<string[]>([]);
  const [loaders, setLoaders] = useState<string[]>([]);

  const handleSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPending(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    
    // Server Action呼び出し
    const result = await createIdea(formData).catch((err) => { setPending(false); throw err; });
    
    if (result && result.error) {
      setError(result.error as { [key: string]: string[] });
      setPending(false);
    } else if (result && result.success && result.id) {
      router.push(`/ideas/${result.id}`);
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 5 }}>
      <Box sx={{ mb: 4 }}>
        <LinkButton startIcon={<ArrowBackIcon />} href="/ideas" sx={{ mb: 2 }}>
          {tIdea("backToList")}
        </LinkButton>
        <Typography variant="h4" sx={{ fontWeight: 800 }}>
          {tIdea("postIdeaTitle")}
        </Typography>
      </Box>

      <Card variant="outlined" sx={{ borderRadius: 3 }}>
        <CardContent sx={{ p: 4 }}>
          <form onSubmit={handleSubmit}>
            <Stack spacing={4}>
              {error?.server && (
                <Typography color="error" variant="body2">
                  {error.server[0]}
                </Typography>
              )}

              <TextField
                id="title"
                name="title"
                label={tIdea("fields.title")}
                fullWidth
                required
                error={!!error?.title}
                helperText={error?.title?.[0] || tIdea("fields.titlePlaceholder")}
                disabled={pending}
                size="small"
              />

              <FormControl fullWidth size="small">
                <InputLabel>{tCommon("format")}</InputLabel>
                <Select
                  name="contentFormat"
                  label={tCommon("format")}
                  defaultValue={defaultBodyFormat}
                  disabled={pending}
                >
                  <MenuItem value="markdown">{tCommon("formatOptions.markdown")}</MenuItem>
                  <MenuItem value="plaintext">{tCommon("formatOptions.plaintext")}</MenuItem>
                  <MenuItem value="pukiwiki">{tCommon("formatOptions.pukiwiki")}</MenuItem>
                </Select>
              </FormControl>

              <TextField
                id="content"
                name="content"
                label={tIdea("fields.content")}
                fullWidth
                required
                multiline
                rows={6}
                error={!!error?.content}
                helperText={error?.content?.[0] || tIdea("fields.contentPlaceholder")}
                disabled={pending}
              />

              <TagAutocomplete
                availableTags={availableTags}
                tags={tags}
                onChange={setTags}
                label={tIdea("fields.tags")}
                placeholder={tIdea("fields.tags")}
                size="small"
              />
              {tags.map((tag) => (
                <input type="hidden" name="tags" value={tag} key={`hidden-tag-${tag}`} />
              ))}

              <Stack direction={{ xs: "column", sm: "row" }} spacing={3}>
                <Box sx={{ flex: 1 }}>
                  <LoaderAutocomplete
                    availablePlatforms={availablePlatforms}
                    loaders={loaders}
                    onChange={setLoaders}
                    label={tIdea("fields.loaders")}
                    size="small"
                  />
                  {loaders.map((loader) => (
                    <input type="hidden" name="loaders" value={loader} key={`hidden-loader-${loader}`} />
                  ))}
                </Box>
                <Box sx={{ flex: 1 }}>
                  <McVersionAutocomplete
                    value={mcVersions}
                    onChange={setMcVersions}
                    label={tIdea("fields.mcVersions")}
                    size="small"
                  />
                  {mcVersions.map((mc) => (
                    <input type="hidden" name="mcVersions" value={mc} key={`hidden-mc-${mc}`} />
                  ))}
                </Box>
              </Stack>

              <FormControl fullWidth size="small">
                <InputLabel>{tIdea("fields.visibility")}</InputLabel>
                <Select
                  name="visibility"
                  label={tIdea("fields.visibility")}
                  defaultValue={defaultVisibility}
                  disabled={pending}
                >
                  <MenuItem value="public">{tCommon("visibility.public")}</MenuItem>
                  <MenuItem value="unlisted">{tCommon("visibility.unlisted")}</MenuItem>
                  <MenuItem value="private">{tCommon("visibility.private")}</MenuItem>
                  <MenuItem value="draft">{tCommon("visibility.draft")}</MenuItem>
                </Select>
              </FormControl>

              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pt: 2, gap: 2, flexWrap: "wrap" }}>
                <SettingsLink href="/settings/posting" label={tSettings("posting.title")} color="inherit" sx={{ color: "text.secondary" }} />
                <Button
                  type="submit"
                  variant="contained"
                  disabled={pending}
                  sx={{ px: 5 }}
                >
                  {pending ? tIdea("submitting") : tIdea("submitIdea")}
                </Button>
              </Box>
            </Stack>
          </form>
        </CardContent>
      </Card>
    </Container>
  );
}
