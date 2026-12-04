import { accountServer } from "../account/server";

export async function adminAccount() {
  const client = await accountServer();
  if (!client) return null;
  const { data: { user } } = await client.auth.getUser();
  if (!user) return null;
  const { data, error } = await client.rpc("bijoux_is_admin");
  return !error && data === true ? { client, user } : null;
}

export async function scienceAdmin(path: string, init?: RequestInit) {
  const base = process.env.SCIENCE_API_URL;
  const secret = process.env.SCIENCE_ADMIN_SECRET;
  if (!base || !secret || secret.length < 32) return null;
  return fetch(new URL("/science/admin" + path, base), {
    ...init, cache: "no-store", signal: AbortSignal.timeout(6000),
    headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
  }).catch(() => null);
}
