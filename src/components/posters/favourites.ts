"use client";

import { useSyncExternalStore } from "react";

/** Saved posters live on this device only (localStorage), shared by every poster on the page. */
const KEY = "posters:fav";
const EVENT = "posters:fav";
const EMPTY = "[]";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useFavourites(): [Set<number>, (i: number) => void] {
  const raw = useSyncExternalStore(subscribe, read, () => EMPTY);
  let list: number[] = [];
  try {
    list = JSON.parse(raw) as number[];
  } catch {}
  const set = new Set(list);
  const toggle = (i: number) => {
    const next = set.has(i) ? list.filter((x) => x !== i) : [...list, i];
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  };
  return [set, toggle];
}
