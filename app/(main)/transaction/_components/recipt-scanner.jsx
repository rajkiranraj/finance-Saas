"use client";

import { useRef, useState } from "react";
import { ScanLine, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import useFetch from "@/hooks/use-fetch";
import { scanReceipt } from "@/actions/transaction";

const types = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export function ReceiptScanner({ onScanComplete, provider, enabled, highlighted }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState("");
  const { loading, fn, error } = useFetch(scanReceipt);

  function choose(candidate) {
    setNotice("");
    if (!candidate || !types.includes(candidate.type) || !candidate.size || candidate.size > 5 * 1024 * 1024) {
      setFile(null);
      setNotice("Choose a JPEG, PNG, WebP or PDF up to 5 MiB.");
      return;
    }
    setFile(candidate);
  }

  async function scan() {
    setNotice("");
    const draft = await fn(file);
    if (draft) {
      onScanComplete(draft);
      setNotice(draft.uncertain
        ? "Some fields couldn’t be read. Check the receipt and complete the missing details."
        : "Receipt details added to your draft. Review them before saving.");
    }
  }

  return (
    <section id="receipt" className={`scroll-mt-28 rounded-2xl border bg-secondary/45 p-4 sm:p-5 ${highlighted ? "ring-1 ring-primary/35" : ""}`}>
      <div className="flex items-center gap-2">
        <ScanLine size={18} aria-hidden="true" className="text-primary" />
        <h2 className="font-semibold">Add with AI receipt</h2>
      </div>
      {enabled ? (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            Scan sends the selected file to {provider === "groq" ? "Groq" : "Google Gemini"} for extraction. Review the draft before saving.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">JPEG, PNG, WebP or {provider === "groq" ? "text-based PDF" : "PDF"} up to 5 MiB.</p>
          <input ref={input} type="file" hidden accept={types.join(",")} onChange={(event) => {
            if (event.target.files[0]) choose(event.target.files[0]);
            event.target.value = "";
          }} />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button type="button" disabled={loading} variant="outline" onClick={() => input.current.click()}>
              <Upload aria-hidden="true" />{file ? "Change receipt" : "Choose receipt"}
            </Button>
            <Button type="button" disabled={!file || loading} onClick={scan}>{loading ? "Scanning…" : "Scan receipt"}</Button>
            {file && <span className="max-w-full truncate text-xs text-muted-foreground">{file.name}</span>}
          </div>
          {(notice || error) && <p className="mt-3 text-sm" role="status">{notice || error.message}</p>}
        </>
      ) : <p className="mt-2 text-sm text-muted-foreground">Receipt scanning is unavailable. Enter the receipt details below.</p>}
    </section>
  );
}
