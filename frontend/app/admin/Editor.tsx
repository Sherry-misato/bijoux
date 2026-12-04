"use client";

import { useActionState, useState } from "react";
import { operate } from "./actions";

export default function Editor({ id, content }: { id: string; content: object }) {
  const [status, submit, busy] = useActionState(operate, "");
  const [text, setText] = useState(() => JSON.stringify(content, null, 2));
  return <form className="growth-list" action={submit}>
    <label className="growth-field">記事の編集内容（JSON）<textarea name="content" rows={12}
      value={text} onChange={(event) => setText(event.target.value)} maxLength={20000} required /></label>
      <input type="hidden" name="id" value={id} />
      <div className="pause-actions">
        <button className="bijoux-button secondary" name="action" value="draft" disabled={busy}>下書き保存</button>
        <button className="bijoux-button" name="action" value="publish" disabled={busy}>確認して公開・更新</button>
      </div>
      <label><input type="checkbox" name="confirm" /> 非公開または編集データの削除を確認</label>
      <div className="pause-actions">
        <button className="bijoux-button secondary" name="action" value="unpublish" disabled={busy}>非公開にする</button>
        <button className="bijoux-button secondary" name="action" value="delete" disabled={busy}>編集データを削除</button>
      </div>
    <p role="status">{status}</p>
  </form>;
}
