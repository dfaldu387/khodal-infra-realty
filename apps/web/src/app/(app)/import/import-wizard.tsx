'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle, ArrowRight, CheckCircle2, FileUp, Loader2, RotateCcw, Upload,
} from 'lucide-react'
import { Button } from '@khodal/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@khodal/ui/card'
import { Badge } from '@khodal/ui/badge'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@khodal/ui/select'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import { Label } from '@khodal/ui/label'
import { cn } from '@khodal/ui/utils'
import type { ImportEntity } from '@/lib/import/schemas'

type Step = 'pick' | 'map' | 'done'
const SKIP = '__skip__'

interface Preview {
  columns: string[]
  sample: Record<string, string>[]
  totalRows: number
  suggested: Record<string, string>
}

interface Summary {
  ok: boolean
  entity: string
  totalRows: number
  inserted: number
  skipped: number
  errors: { row: number; reason: string }[]
  errorCount: number
}

export function ImportWizard({ entities }: { entities: ImportEntity[] }) {
  const router = useRouter()
  const [step, setStep] = React.useState<Step>('pick')
  const [entityKey, setEntityKey] = React.useState(entities[0].key)
  const [file, setFile] = React.useState<File | null>(null)
  const [preview, setPreview] = React.useState<Preview | null>(null)
  const [mapping, setMapping] = React.useState<Record<string, string>>({})
  const [summary, setSummary] = React.useState<Summary | null>(null)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [dragging, setDragging] = React.useState(false)

  const entity = entities.find((e) => e.key === entityKey)!

  function reset() {
    setStep('pick'); setFile(null); setPreview(null)
    setMapping({}); setSummary(null); setError(null)
  }

  async function onFileChosen(chosen: File) {
    setFile(chosen)
    setPending(true)
    setError(null)

    const fd = new FormData()
    fd.set('file', chosen)
    fd.set('step', 'preview')
    fd.set('entity', entityKey)

    const res = await fetch('/api/import', { method: 'POST', body: fd })
    const json = await res.json()
    setPending(false)

    if (!res.ok) { setError(json.error ?? 'Could not read that file.'); return }

    setPreview(json as Preview)
    setMapping(json.suggested ?? {})
    setStep('map')
  }

  async function onCommit() {
    if (!file) return
    setPending(true)
    setError(null)

    const clean = Object.fromEntries(
      Object.entries(mapping).filter(([, col]) => col && col !== SKIP),
    )

    const fd = new FormData()
    fd.set('file', file)
    fd.set('step', 'commit')
    fd.set('entity', entityKey)
    fd.set('mapping', JSON.stringify(clean))

    const res = await fetch('/api/import', { method: 'POST', body: fd })
    const json = await res.json()
    setPending(false)

    if (!res.ok) { setError(json.error ?? 'Import failed.'); return }

    setSummary(json as Summary)
    setStep('done')
    router.refresh()
  }

  const missingRequired = entity.fields
    .filter((f) => f.required && (!mapping[f.key] || mapping[f.key] === SKIP))
    .map((f) => f.label)

  return (
    <div className="max-w-5xl space-y-5 p-6">
      {/* ------------------------------------------------------ stepper */}
      <ol className="flex items-center gap-2 text-[13px]">
        {([
          ['pick', '1. Choose a file'],
          ['map', '2. Map the columns'],
          ['done', '3. Review'],
        ] as const).map(([key, label], i) => (
          <li key={key} className="flex items-center gap-2">
            <span className={cn(
              'rounded-md border px-2.5 py-1 font-medium',
              step === key ? 'border-primary bg-primary text-primary-foreground'
                : 'text-muted-foreground bg-card',
            )}>
              {label}
            </span>
            {i < 2 && <ArrowRight className="text-muted-foreground size-3.5" />}
          </li>
        ))}
      </ol>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-danger-line bg-danger-soft px-3 py-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger-text" />
          <p className="text-[13px] text-danger-text">{error}</p>
        </div>
      )}

      {/* --------------------------------------------------- step: pick */}
      {step === 'pick' && (
        <Card>
          <CardHeader className="pb-0"><CardTitle>What are you importing?</CardTitle></CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {entities.map((e) => (
                <button
                  key={e.key}
                  onClick={() => setEntityKey(e.key)}
                  className={cn(
                    'rounded-lg border p-3 text-left transition-colors',
                    entityKey === e.key ? 'border-primary ring-ring/20 ring-2' : 'hover:bg-accent',
                  )}
                >
                  <p className="text-[13px] font-medium">{e.label}</p>
                  <p className="text-muted-foreground mt-0.5 text-[12px] leading-relaxed">{e.description}</p>
                </button>
              ))}
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                const dropped = e.dataTransfer.files?.[0]
                if (dropped) void onFileChosen(dropped)
              }}
              className={cn(
                'flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 transition-colors',
                dragging ? 'border-primary bg-accent' : 'border-border',
              )}
            >
              {pending ? (
                <>
                  <Loader2 className="text-muted-foreground size-6 animate-spin" />
                  <p className="text-[13px]">Reading {file?.name}…</p>
                </>
              ) : (
                <>
                  <FileUp className="text-muted-foreground size-6" />
                  <p className="text-[13px] font-medium">Drop a CSV or Excel file here</p>
                  <p className="text-muted-foreground text-[12px]">.csv, .tsv or .xlsx — up to 8 MB, 5,000 rows</p>
                  <label className="mt-2">
                    <input
                      type="file" className="sr-only"
                      accept=".csv,.tsv,.xlsx,.xlsm,.xls"
                      onChange={(e) => {
                        const chosen = e.target.files?.[0]
                        if (chosen) void onFileChosen(chosen)
                      }}
                    />
                    <span className="bg-primary text-primary-foreground inline-flex h-8 cursor-pointer items-center rounded-md px-3 text-[13px] font-medium">
                      Browse files
                    </span>
                  </label>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ---------------------------------------------------- step: map */}
      {step === 'map' && preview && (
        <>
          <Card>
            <CardHeader className="flex-row items-center justify-between pb-0">
              <div>
                <CardTitle>Map your columns to {entity.label.toLowerCase()}</CardTitle>
                <p className="text-muted-foreground mt-0.5 text-[13px]">
                  {file?.name} · {preview.totalRows} data row(s) · {preview.columns.length} column(s).
                  Best guesses are filled in — correct anything that looks wrong.
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={reset}><RotateCcw /> Start over</Button>
            </CardHeader>
            <CardContent className="grid gap-3 pt-4 sm:grid-cols-2">
              {entity.fields.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <Label htmlFor={`map-${field.key}`}>
                    {field.label}
                    {field.required && <span className="text-destructive">*</span>}
                  </Label>
                  <Select
                    value={mapping[field.key] ?? SKIP}
                    onValueChange={(v) => setMapping((m) => ({ ...m, [field.key]: v }))}
                  >
                    <SelectTrigger id={`map-${field.key}`} size="sm">
                      <SelectValue placeholder="Skip this field" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SKIP}>— skip —</SelectItem>
                      {preview.columns.map((col) => (
                        <SelectItem key={col} value={col}>{col}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {field.hint && <p className="text-muted-foreground text-[12px]">{field.hint}</p>}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-0"><CardTitle>First rows as they will be read</CardTitle></CardHeader>
            <CardContent className="px-0 pt-3 pb-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    {entity.fields
                      .filter((f) => mapping[f.key] && mapping[f.key] !== SKIP)
                      .map((f) => <TableHead key={f.key} className="first:pl-5">{f.label}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.sample.slice(0, 8).map((row, i) => (
                    <TableRow key={i}>
                      {entity.fields
                        .filter((f) => mapping[f.key] && mapping[f.key] !== SKIP)
                        .map((f) => (
                          <TableCell key={f.key} className="max-w-[200px] truncate text-[13px] first:pl-5">
                            {row[mapping[f.key]] || <span className="text-muted-foreground">—</span>}
                          </TableCell>
                        ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="flex items-center justify-between gap-3">
            {missingRequired.length > 0 ? (
              <p className="text-[13px] text-warning-text">
                Still to map: <strong>{missingRequired.join(', ')}</strong>
              </p>
            ) : (
              <p className="text-muted-foreground text-[13px]">
                Ready to import {preview.totalRows} row(s) into {entity.label.toLowerCase()}.
              </p>
            )}
            <Button onClick={onCommit} disabled={pending || missingRequired.length > 0}>
              {pending ? <Loader2 className="animate-spin" /> : <Upload />}
              Import {preview.totalRows} row(s)
            </Button>
          </div>
        </>
      )}

      {/* --------------------------------------------------- step: done */}
      {step === 'done' && summary && (
        <Card>
          <CardContent className="space-y-4 py-6">
            <div className="flex items-start gap-3">
              {summary.errorCount === 0
                ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success-text" />
                : <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning-text" />}
              <div>
                <p className="font-medium">
                  {summary.inserted} of {summary.totalRows} row(s) imported into {entity.label.toLowerCase()}.
                </p>
                <p className="text-muted-foreground mt-0.5 text-[13px]">
                  {summary.errorCount === 0
                    ? 'Every row went in cleanly.'
                    : `${summary.errorCount} row(s) were skipped — the reasons are listed below. Fix them in the sheet and re-import just those.`}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <Badge variant="plain" className="border border-success-line bg-success-soft text-success-text">
                {summary.inserted} imported
              </Badge>
              {summary.skipped > 0 && (
                <Badge variant="plain" className="border border-warning-line bg-warning-soft text-warning-text">
                  {summary.skipped} skipped
                </Badge>
              )}
            </div>

            {summary.errors.length > 0 && (
              <div className="max-h-64 overflow-y-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow><TableHead className="pl-4">Row</TableHead><TableHead>Why it was skipped</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.errors.map((e, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular pl-4 font-medium">{e.row}</TableCell>
                        <TableCell className="text-[13px]">{e.reason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={reset}><RotateCcw /> Import another file</Button>
              <Button variant="outline" onClick={() => router.push(`/${summary.entity}`)}>
                View {entity.label.toLowerCase()}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
