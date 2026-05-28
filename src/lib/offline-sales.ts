"use client";

import { openDB, type DBSchema } from "idb";
import type { OfflineSale } from "./mart-data";

interface WintMartDb extends DBSchema {
  offlineSales: {
    key: string;
    value: OfflineSale;
    indexes: { "by-created": string };
  };
}

const dbName = "wint-mart-pos";

async function getDb() {
  return openDB<WintMartDb>(dbName, 1, {
    upgrade(db) {
      const store = db.createObjectStore("offlineSales", { keyPath: "id" });
      store.createIndex("by-created", "createdAt");
    },
  });
}

export async function saveOfflineSale(sale: OfflineSale) {
  const db = await getDb();
  await db.put("offlineSales", sale);
}

export async function listOfflineSales() {
  const db = await getDb();
  return db.getAllFromIndex("offlineSales", "by-created");
}

export async function clearOfflineSales() {
  const db = await getDb();
  const keys = await db.getAllKeys("offlineSales");
  await Promise.all(keys.map((key) => db.delete("offlineSales", key)));
}
