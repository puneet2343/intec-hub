/** The demo data of this visitor in the database of the browser (IndexedDB). Only the newest copy is kept. */
export type Copy = { revision: number; data: ArrayBuffer };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("intec-hub-demo", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("copies");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readCopy(id: string): Promise<Copy | null> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("copies").objectStore("copies").get(id);
      request.onsuccess = () => resolve((request.result as Copy | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function writeCopy(id: string, copy: Copy): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const work = db.transaction("copies", "readwrite");
      work.objectStore("copies").clear();
      work.objectStore("copies").put(copy, id);
      work.oncomplete = () => resolve();
      work.onabort = work.onerror = () => reject(work.error);
    });
  } finally { db.close(); }
}
