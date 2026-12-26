"use client";

import { useState } from "react";
import Button from "@mui/material/Button";
import EditIcon from "@mui/icons-material/Edit";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import type { CollectionData } from "./EditListDialog";

// ダイアログは開くまで不要なので client 専用で遅延ロードし、サーバーバンドルから外す。
const EditListDialog = dynamic(() => import("./EditListDialog"), { ssr: false });

export default function ListActions({ isOwner, collection, ownerUsername }: { isOwner: boolean; collection: CollectionData; ownerUsername?: string }) {
  const t = useTranslations("List");
  const [open, setOpen] = useState(false);

  if (!isOwner) return null;

  return (
    <>
      <Button 
        variant="outlined" 
        startIcon={<EditIcon />}
        onClick={() => setOpen(true)}
        size="small"
      >
        {t("editList")}
      </Button>
      {open && (
        <EditListDialog 
          open={open}
          onClose={() => setOpen(false)}
          collection={collection}
          ownerUsername={ownerUsername}
        />
      )}
    </>
  );
}
