import type { ReadingExam } from "../schemas/types";
import type { ReadingAnswers, ReadingScore } from "../reading/scoring";

const databaseName = "freeielts";
const databaseVersion = 1;
const storeName = "attempts";

export interface StoredAttempt {
  id: string;
  exam: ReadingExam;
  answers: ReadingAnswers;
  status: "in_progress" | "submitted";
  startedAt: string;
  updatedAt: string;
  deadline: number;
  result?: ReadingScore;
}

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available"));
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, databaseVersion);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(storeName)) {
          database.createObjectStore(storeName, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("Could not open IndexedDB"));
      request.onblocked = () =>
        reject(new Error("IndexedDB upgrade was blocked"));
    });
  }
  return databasePromise;
}

async function runRequest<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    let result: T;
    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"));
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export async function saveAttempt(attempt: StoredAttempt): Promise<void> {
  await runRequest("readwrite", (store) => store.put(attempt));
}

export async function getAttempt(
  id: string,
): Promise<StoredAttempt | undefined> {
  return runRequest(
    "readonly",
    (store) => store.get(id) as IDBRequest<StoredAttempt | undefined>,
  );
}

export async function listAttempts(): Promise<StoredAttempt[]> {
  const attempts = await runRequest(
    "readonly",
    (store) => store.getAll() as IDBRequest<StoredAttempt[]>,
  );
  return attempts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listResults(): Promise<StoredAttempt[]> {
  const attempts = await listAttempts();
  return attempts.filter(
    (attempt) => attempt.status === "submitted" && attempt.result,
  );
}

export async function deleteAttempt(id: string): Promise<void> {
  await runRequest("readwrite", (store) => store.delete(id));
}

export async function exportAllData(): Promise<string> {
  const attempts = await listAttempts();
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      attempts,
    },
    null,
    2,
  );
}

export async function deleteAllData(): Promise<void> {
  await runRequest("readwrite", (store) => store.clear());
}
