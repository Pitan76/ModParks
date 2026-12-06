"use client";

import { useEffect, useState } from "react";

/**
 * 静的に書き出したページが、表示データを modparks-api から取りに行くためのフック。
 *
 * 以前はサーバーコンポーネントが DB の値（Date を含む）をそのまま props で渡していた。
 * JSON では Date が ISO 文字列になるので、受け取った時点で Date に戻し、既存の画面部品をそのまま使えるようにする。
 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const reviveDates = (_key: string, value: unknown) => (typeof value === "string" && ISO_DATE.test(value) ? new Date(value) : value);

export type AppData<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error"; httpStatus: number };

/** 失敗は画面で扱う（未ログインの 401 は RequireLogin が先にログインへ戻す） */
async function load<T>(path: string): Promise<AppData<T>> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) return { status: "error", httpStatus: res.status };
  return { status: "ready", data: JSON.parse(await res.text(), reviveDates) as T };
}

/**
 * @param path /api/app/ から始まるパス。null なら取りに行かない（前提が揃うまで待つとき）
 * @param version 値を変えると取り直す（保存後の再表示など）
 */
export function useAppData<T>(path: string | null, version = 0): AppData<T> {
  const key = path ? `${version}:${path}` : null;
  // どの要求に対する結果かを一緒に持ち、要求が変わったら結果が届くまで loading として扱う
  const [loaded, setLoaded] = useState<{ key: string; path: string; result: AppData<T> } | null>(null);

  useEffect(() => {
    if (!path || !key) return;
    let active = true;
    load<T>(path)
      .catch((): AppData<T> => ({ status: "error", httpStatus: 0 }))
      .then((result) => { if (active) setLoaded({ key, path, result }); });
    return () => { active = false; };
  }, [path, key]);

  if (!loaded) return { status: "loading" };
  if (loaded.key === key) return loaded.result;
  // 読み直し（version だけの変更）の間は前の値を出し続け、入力中の状態や画面の位置を失わせない
  return loaded.path === path ? loaded.result : { status: "loading" };
}
