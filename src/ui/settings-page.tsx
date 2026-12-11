import { useEffect, useState, type FormEvent } from "react";
import { keyStore } from "../storage/key-store";
import { AnthropicProvider } from "../llm/anthropic-provider";
import { LlmError } from "../llm/provider";
import { exportAll, hasAnyData, importAll, parseExport } from "../storage/export-import";
import { useProvider } from "./use-provider";

type Message = { tone: "ok" | "error"; text: string } | null;

export function SettingsPage() {
  const provider = useProvider();
  const [keyInput, setKeyInput] = useState("");
  const [remember, setRemember] = useState(true);
  const [remembered, setRemembered] = useState(false);
  const [keyMessage, setKeyMessage] = useState<Message>(null);
  const [testing, setTesting] = useState(false);
  const [backupMessage, setBackupMessage] = useState<Message>(null);

  useEffect(() => {
    void keyStore.isRemembered().then(setRemembered);
  }, [provider]);

  const saveKey = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await keyStore.set(keyInput, remember);
      setKeyInput("");
      setKeyMessage({ tone: "ok", text: remember ? "Key saved on this device." : "Key held for this session only. It is gone when you close or reload the page." });
    } catch (error) {
      setKeyMessage({ tone: "error", text: (error as Error).message });
    }
  };

  const testKey = async () => {
    const key = keyStore.get();
    if (!key) return;
    setTesting(true);
    setKeyMessage(null);
    try {
      await new AnthropicProvider(key).testKey();
      setKeyMessage({ tone: "ok", text: "The key works." });
    } catch (error) {
      setKeyMessage({ tone: "error", text: error instanceof LlmError ? error.message : "The key could not be checked." });
    } finally {
      setTesting(false);
    }
  };

  const forgetKey = async () => {
    await keyStore.forget();
    setKeyMessage({ tone: "ok", text: "Key removed from this device." });
  };

  const exportBackup = async () => {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trip-voice-writer-backup-${data.exportedAt.slice(0, 10)}.json`;
    a.click();
    // Revoking straight away can cancel the download in some browsers.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setBackupMessage({ tone: "ok", text: "Backup downloaded. It contains trips, brand and content, never your API key." });
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    const parsed = parseExport(await file.text());
    if (!parsed.ok) {
      setBackupMessage({ tone: "error", text: parsed.error });
      return;
    }
    if ((await hasAnyData()) && !window.confirm("Importing replaces all trips, the brand document and all content on this device. Continue?")) {
      setBackupMessage(null);
      return;
    }
    try {
      await importAll(parsed.data);
      setBackupMessage({ tone: "ok", text: `Imported ${parsed.data.trips.length} trips and ${parsed.data.content.length} content items.` });
    } catch (error) {
      setBackupMessage({ tone: "error", text: `The import failed and nothing was changed: ${(error as Error).message}` });
    }
  };

  return (
    <section className="page">
      <h1>Settings</h1>

      <h2>Anthropic API key</h2>
      <p className="muted">
        The app uses your agency's own key. It stays on this device and is sent only to api.anthropic.com. Status:{" "}
        <strong data-testid="key-status">{provider ? (remembered ? "saved on this device" : "held for this session") : "no key"}</strong>
      </p>
      <form onSubmit={saveKey} className="stack">
        <label htmlFor="api-key">API key</label>
        <input
          id="api-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
          placeholder="sk-ant-..."
        />
        <label className="checkbox">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Remember on this device
        </label>
        <div className="row">
          <button type="submit" className="primary" disabled={!keyInput.trim()}>
            Save key
          </button>
          <button type="button" onClick={testKey} disabled={!provider || testing}>
            {testing ? "Testing..." : "Test key"}
          </button>
          <button type="button" onClick={forgetKey} disabled={!provider}>
            Forget key
          </button>
        </div>
      </form>
      {keyMessage && (
        <p role="status" className={keyMessage.tone === "ok" ? "notice notice--ok" : "notice notice--error"}>
          {keyMessage.text}
        </p>
      )}

      <h2>Backup</h2>
      <p className="muted">Download everything as one file to keep a backup or move to another device.</p>
      <div className="row">
        <button type="button" onClick={exportBackup}>
          Export backup
        </button>
        <label className="button">
          Import backup
          <input type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => void importBackup(e.target.files?.[0])} />
        </label>
      </div>
      {backupMessage && (
        <p role="status" className={backupMessage.tone === "ok" ? "notice notice--ok" : "notice notice--error"}>
          {backupMessage.text}
        </p>
      )}
    </section>
  );
}
