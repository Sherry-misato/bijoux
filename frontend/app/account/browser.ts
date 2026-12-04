"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "./config";

export function accountBrowser() {
  return supabaseUrl && supabaseKey ? createBrowserClient(supabaseUrl, supabaseKey) : null;
}
