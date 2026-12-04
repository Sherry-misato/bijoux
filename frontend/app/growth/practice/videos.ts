function openVideos() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("bijoux-practice-media", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("videos");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openVideos();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("videos", mode);
      const request = action(transaction.objectStore("videos"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? request.error);
    });
  } finally { db.close(); }
}

const mediaKey = (id: string, owner = activeAccount()) => scopedKey("media:" + id, owner);
export const readVideo = (id: string, owner = activeAccount()) => transact<Blob | undefined>("readonly", (store) =>
  store.get(owner ? mediaKey(id, owner) : id));
export const writeVideo = (id: string, file: Blob) => transact("readwrite", (store) =>
  store.put(file, activeAccount() ? mediaKey(id) : id));
export const deleteVideo = (id: string) => transact("readwrite", (store) => store.delete(activeAccount() ? mediaKey(id) : id));

export async function clearAccountVideos(owner: string) {
  const ids = await transact<IDBValidKey[]>("readonly", (store) => store.getAllKeys());
  const prefix = mediaKey("", owner);
  for (const id of ids) {
    if (typeof id === "string" && id.startsWith(prefix)) await transact("readwrite", (store) => store.delete(id));
  }
}
import { activeAccount, scopedKey } from "../../account/device";

