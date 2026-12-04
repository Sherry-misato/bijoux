"use client";

import { useEffect, useState } from "react";
import { deviceEvent, deviceGet, deviceSet } from "../account/device";

const key = "bijoux-science-favorites";
const changeEvent = "science-favorites-changed";

function readFavorites(): string[] {
  const saved: unknown = JSON.parse(deviceGet(key) ?? "[]");
  return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
}

export function useFavorites() {
  const [ids, setIds] = useState<string[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    const refresh = () => {
      try {
        setIds(readFavorites());
        setError(false);
      } catch {
        setError(true);
      }
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(changeEvent, refresh);
    window.addEventListener(deviceEvent, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(changeEvent, refresh);
      window.removeEventListener(deviceEvent, refresh);
    };
  }, []);

  function toggle(id: string) {
    try {
      const current = readFavorites();
      const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
      deviceSet(key, JSON.stringify(next));
      window.dispatchEvent(new Event(changeEvent));
    } catch {
      setError(true);
    }
  }

  return { ids, error, toggle };
}

export function FavoriteButton({ id }: { id: string }) {
  const { ids, error, toggle } = useFavorites();
  const saved = ids.includes(id);
  return (
    <div>
      <button type="button" className="bijoux-button secondary" aria-pressed={saved} onClick={() => toggle(id)}>
        {saved ? "お気に入りから外す" : "お気に入りに保存"}
      </button>
      {error && <p role="alert">このブラウザーでお気に入りを保存できません。</p>}
    </div>
  );
}
