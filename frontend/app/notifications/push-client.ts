"use client";

import { scopedKey } from "../account/device";

export const pushDeviceKey = "bijoux-push-device-v1";

export function supportsPush() {
  return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function deviceId(owner: string) {
  return localStorage.getItem(scopedKey(pushDeviceKey, owner));
}

export async function notificationRequest(owner: string, body?: object) {
  const response = await fetch("/api/notifications", {
    method: body ? "POST" : "GET", cache: "no-store",
    headers: { "x-bijoux-account": owner, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function publicKey(value: string) {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (character) => character.charCodeAt(0));
}

export async function registerDevice(owner: string, key: string, label: string) {
  if (!supportsPush()) throw new Error("unsupported");
  // iOS requires the permission request to run directly from the user's click.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission);
  const id = deviceId(owner) ?? crypto.randomUUID();
  localStorage.setItem(scopedKey(pushDeviceKey, owner), id);
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("worker-not-ready")), 8000); }),
  ]).finally(() => clearTimeout(timer));
  const applicationServerKey = publicKey(key);
  let subscription = await registration.pushManager.getSubscription();
  const currentKey = subscription?.options.applicationServerKey;
  if (subscription && currentKey && new Uint8Array(currentKey).some((byte, index) => applicationServerKey[index] !== byte)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  await notificationRequest(owner, { action: "register", deviceId: id, label, subscription: subscription.toJSON() });
}

export async function unregisterDevice(owner: string, id: string) {
  await notificationRequest(owner, { action: "unregister", deviceId: id });
  if (id !== deviceId(owner)) return;
  if (supportsPush()) {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  }
  localStorage.removeItem(scopedKey(pushDeviceKey, owner));
}

export async function unregisterOnLogout(owner: string) {
  const id = deviceId(owner);
  if (id) await unregisterDevice(owner, id);
}
