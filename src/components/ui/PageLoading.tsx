import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";

/** データを取りに行っている間の表示。画面ごとに体裁がぶれないよう共通化する */
export default function PageLoading() {
  return (
    <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
      <CircularProgress size={32} />
    </Box>
  );
}
