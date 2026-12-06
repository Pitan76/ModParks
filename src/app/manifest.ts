import { MetadataRoute } from "next";

/** 静的書き出しでビルド時に一度だけ生成する */
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ModParks",
    short_name: "ModParks",
    description: "Minecraft Java Edition向けのMOD/プラグインを簡単に公開、検索、ダウンロードできる日本発プラットフォーム",
    start_url: "/",
    display: "standalone",
    background_color: "#121212",
    theme_color: "#121212",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
