"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useSessionToken } from "@/components/clerk-session";
import { api } from "@/lib/api/browser";
import { formatCurrencyINR } from "@/lib/utils";

export default function CsvImport({ accounts }) {
  const [selected, setSelected] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const accountId = selected || accounts.find(account => account.isDefault)?.id || accounts[0]?.id;
  const getToken = useSessionToken();
  const router = useRouter();

  async function submit(confirm) {
    if (!file || !accountId) return;
    setMessage("");
    setBusy(true);
    try {
      if (file.size > 256 * 1024) throw new Error("Choose a CSV up to 256 KiB.");
      const csv = await file.text();
      const result = await api("transactions/import-csv/", "POST", { accountId, csv, ...(confirm && { previewToken: preview.previewToken }) }, await getToken());
      if (confirm) {
        setPreview(null);
        setMessage(`Imported ${result.imported} transactions. Skipped ${result.duplicates.length} duplicates.`);
        router.refresh();
      } else setPreview(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="workspace-panel space-y-3">
      <h2 className="text-xl font-semibold">Import transactions</h2>
      <p className="text-sm text-muted-foreground">Use a WelthIQ CSV export or the template. Preview validates the file before anything is saved.</p>
      <a download="welthiq-import.csv" href={"data:text/csv;charset=utf-8," + encodeURIComponent("Date,Type,Amount (INR),Category,Description\n")} className="text-sm text-primary underline">Download CSV template</a>
      {accounts.length ? (
        <div className="flex flex-wrap gap-3">
          <label className="text-sm">Account
            <select className="mt-1 block max-w-full rounded-xl border bg-card p-2" disabled={busy} value={accountId} onChange={event => { setSelected(event.target.value); setPreview(null); }}>
              {accounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-sm">CSV file
            <input className="mt-1 block max-w-full" disabled={busy} type="file" accept=".csv,text/csv" onChange={event => { setFile(event.target.files[0]); setPreview(null); }} />
          </label>
        </div>
      ) : <p className="text-sm">Create an account to begin importing.</p>}
      <Button disabled={busy || !accountId || !file} variant="outline" onClick={() => submit(false)}>Preview import</Button>
      {preview && <div className="space-y-3 rounded-xl border p-4">
        <p>{preview.ready} ready · {preview.duplicates.length} duplicates · {preview.errors.length} errors</p>
        {preview.duplicates.length > 0 && <p className="break-words text-sm">Skipped duplicate rows: {preview.duplicates.join(", ")}</p>}
        {preview.errors.length > 0 && <ul className="max-h-48 overflow-auto text-sm text-destructive">{preview.errors.map(error => <li key={error.row}>Row {error.row}: {error.message}</li>)}</ul>}
        <ul className="space-y-1 text-sm">{preview.rows.map(row => <li key={row.row}>Row {row.row} · {row.description || row.category} · {formatCurrencyINR(row.amount)}</li>)}</ul>
        <Button disabled={busy || !preview.previewToken} onClick={() => submit(true)}>Import transactions</Button>
      </div>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  );
}
