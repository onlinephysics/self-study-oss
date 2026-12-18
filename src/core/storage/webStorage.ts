import type { AppSnapshot } from "../types";
import { createWelcomeMessage } from "../agent/welcome";
import { clearVaultFiles, ensureVaultStructure, writeRoutinePlanFile } from "./vault";

export interface LoadResult {
  snapshot: AppSnapshot;
  version: string;
}

export interface StorageService {
  readonly kind: string;
  load(): Promise<LoadResult>;
  save(snapshot: AppSnapshot): Promise<void>;
  clearAll(): Promise<void>;
}

type WorkerOutbound =
  | { type: "ready"; version: string }
  | { type: "fatal"; error: string }
  | { type: "result"; id: number; ok: boolean; data?: unknown; error?: string };

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

function friendlyStorageError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("another") || lower.includes("install") || lower.includes("access handle") || lower.includes("pool")) {
    return "ব্রাউজার স্টোরেজ চালু করা গেল না — অন্য ট্যাবে অ্যাপটা খোলা থাকলে সেটা বন্ধ করে এখানে রিফ্রেশ করো (ব্রাউজার স্টোরেজ একসাথে দুটো ট্যাবে চলে না)।";
  }
  if (lower.includes("opfs") || lower.includes("secure") || lower.includes("storage")) {
    return "এই ব্রাউজারে লোকাল স্টোরেজ (OPFS) পাওয়া গেল না — Chrome/Edge-এর নতুন ভার্সনে localhost বা HTTPS দিয়ে খোলো।";
  }
  return `লোকাল স্টোরেজ চালু করা গেল না: ${raw}`;
}

export class WebStorage implements StorageService {
  readonly kind = "web-sqlite-opfs";
  private worker: Worker;
  private readyPromise: Promise<string>;
  private pending = new Map<number, PendingCall>();
  private nextId = 1;
  private saveChain: Promise<void> = Promise.resolve();
  version = "";

  constructor() {
    this.worker = new Worker(new URL("./sqliteWorker.ts", import.meta.url), { type: "module" });

    this.readyPromise = new Promise<string>((resolve, reject) => {
      const onReady = (message: WorkerOutbound) => {
        if (message.type === "ready") {
          this.version = message.version;
          resolve(message.version);
        } else if (message.type === "fatal") {
          reject(new Error(friendlyStorageError(message.error)));
        }
      };
      this.worker.onmessage = (event: MessageEvent) => {
        const message = event.data as WorkerOutbound;
        if (!message || typeof message !== "object") return;
        if (message.type === "ready" || message.type === "fatal") {
          onReady(message);
          return;
        }
        if (message.type === "result") {
          const pending = this.pending.get(message.id);
          if (!pending) return;
          this.pending.delete(message.id);
          if (message.ok) pending.resolve(message.data);
          else pending.reject(new Error(message.error || "স্টোরেজে সমস্যা হয়েছে"));
        }
      };
      this.worker.onerror = (event) => {
        reject(new Error(friendlyStorageError(event.message || "worker failed")));
      };
    });
    // Avoid unhandled rejection warnings; errors surface when awaited.
    this.readyPromise.catch(() => undefined);
  }

  private async call<T>(method: "load" | "save" | "clear", payload?: unknown): Promise<T> {
    await this.readyPromise;
    return new Promise<T>((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
      });
      this.worker.postMessage({ id, method, payload });
    });
  }

  async load(): Promise<LoadResult> {
    const result = await this.call<{ snapshot: AppSnapshot; version: string }>("load");
    const snapshot = result.snapshot;
    if (!snapshot.messages || snapshot.messages.length === 0) {
      snapshot.messages = [createWelcomeMessage()];
    }
    if (!Array.isArray(snapshot.topics)) snapshot.topics = [];
    if (!snapshot.profile) snapshot.profile = {};
    if (snapshot.plan === undefined) snapshot.plan = null;
    void ensureVaultStructure();
    return { snapshot, version: result.version || this.version };
  }

  save(snapshot: AppSnapshot): Promise<void> {
    this.saveChain = this.saveChain
      .catch(() => undefined)
      .then(async () => {
        await this.call<null>("save", snapshot);
        void writeRoutinePlanFile(snapshot.plan);
      });
    return this.saveChain;
  }

  async clearAll(): Promise<void> {
    await this.call<null>("clear");
    await clearVaultFiles();
  }
}

export function isWebStorageSupported(): boolean {
  return typeof Worker !== "undefined" && typeof navigator !== "undefined" && Boolean(navigator.storage?.getDirectory);
}
