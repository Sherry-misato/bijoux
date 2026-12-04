import { adminAccount } from "../../operations/server";
import type { Operations } from "../page";

function cell(value: unknown) {
  let text = String(value ?? "");
  if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export async function GET(request: Request) {
  const admin = await adminAccount();
  if (!admin) return new Response(null, { status: 403 });
  const { data, error } = await admin.client.rpc("bijoux_operations");
  if (error || !data) return new Response(null, { status: 503 });
  const summary = data as Operations;
  const kind = new URL(request.url).searchParams.get("kind");
  if (kind !== "feedback" && kind !== "usage") return new Response(null, { status: 400 });
  const rows = kind === "feedback" ?
    [["kind", "created_at", "answers", "message"], ...summary.feedback.map((row) => [row.kind, row.created_at, JSON.stringify(row.answers), row.message])] :
    [["metric", "value"], ...Object.entries(summary).filter(([key]) => key !== "feedback" && key !== "features"),
      ...Object.entries(summary.features)];
  return new Response("\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n"), { headers: {
    "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="bijoux-' + kind + '.csv"',
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
