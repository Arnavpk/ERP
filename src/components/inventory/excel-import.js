"use client";

import { useRef, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Loader2, SearchCheck, Upload } from "lucide-react";
import { importInventoryAction } from "@/actions/inventory-excel";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Upload → check (dry run) → apply. Shows the summary and every failed row. */
export function ExcelImport() {
  const fileRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const { run, pending } = useServerAction(importInventoryAction, {
    onSuccess: (res) => {
      setResult(res);
      setConfirm(false);
      if (res.applied && fileRef.current) {
        fileRef.current.value = "";
        setFileName("");
      }
    },
  });
  const send = (mode) => {
    const file = fileRef.current?.files?.[0];
    const fd = new FormData();
    if (file) fd.append("file", file);
    fd.append("mode", mode);
    return run(fd);
  };
  const s = result?.summary;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Upload className="size-4" /> Import from Excel
        </CardTitle>
        <CardDescription>
          Edit the exported file and upload it here. Rows are matched by Item Code (or by name for new rows). Check first to see what will change; nothing is saved until you apply.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            ref={fileRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              setFileName(e.target.files?.[0]?.name || "");
              setResult(null);
            }}
            className="sm:max-w-sm"
            aria-label="Excel file"
          />
          <div className="flex gap-2">
            <Button variant="outline" disabled={!fileName || pending} onClick={() => send("check")}>
              {pending ? <Loader2 className="animate-spin" /> : <SearchCheck />} Check file
            </Button>
            <Button disabled={!fileName || pending || !s || result.applied} onClick={() => setConfirm(true)}>
              <CheckCircle2 /> Apply changes
            </Button>
          </div>
        </div>
        {!s && fileName && <p className="text-sm text-muted-foreground">Check the file to see the changes before applying them.</p>}

        {s && (
          <div className="grid gap-3 rounded-lg border p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileSpreadsheet className="size-4" /> {s.fileName}: {result.applied ? "imported" : "checked, nothing saved yet"}
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
              {[
                ["Rows", s.totalRows],
                ["New items", s.created],
                ["Updated", s.updated],
                ["Unchanged", s.unchanged],
                ["Failed rows", s.failed],
              ].map(([k, v]) => (
                <div key={k} className="rounded-md bg-muted/50 px-3 py-2">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className={`text-lg font-semibold tabular-nums ${k === "Failed rows" && v ? "text-red-600" : ""}`}>{v}</dd>
                </div>
              ))}
            </dl>
            {s.stockChanges > 0 && <p className="text-xs text-muted-foreground">{s.stockChanges} item(s) get a stock change, recorded in stock history as an Excel adjustment.</p>}
            {s.errors.length > 0 && (
              <div className="max-h-72 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">Row</TableHead>
                      <TableHead className="w-36">Column</TableHead>
                      <TableHead>Problem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {s.errors.map((e, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums">{e.row}</TableCell>
                        <TableCell className="text-muted-foreground">{e.field || "—"}</TableCell>
                        <TableCell>{e.message}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        )}
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Apply this import?"
          description={s ? `${s.created} new item(s) and ${s.updated} update(s) will be saved${s.failed ? `; ${s.failed} failed row(s) are skipped` : ""}. Stock changes are recorded in history.` : ""}
          confirmLabel="Apply import"
          pending={pending}
          onConfirm={() => send("apply")}
        />
      </CardContent>
    </Card>
  );
}
