'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@khodal/ui/dialog'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { Textarea } from '@khodal/ui/textarea'
import { Switch } from '@khodal/ui/switch'
import { saveReminderRule } from '@/app/actions/settings'
import type { ReminderSchedule } from '@khodal/db/types'

export function RuleFormDialog({
  open, onOpenChange, rule,
}: { open: boolean; onOpenChange: (open: boolean) => void; rule: ReminderSchedule | null }) {
  const router = useRouter()
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const blank = React.useMemo(() => ({
    rule_key: '', name: '', offset_days: '0',
    subject_template: 'Reminder: invoice {{invoice_number}} is due on {{due_date}}',
    body_template: '', is_active: true,
  }), [])

  const [form, setForm] = React.useState(blank)

  React.useEffect(() => {
    if (!open) return
    setError(null)
    setForm(rule
      ? {
          rule_key: rule.rule_key,
          name: rule.name,
          offset_days: String(rule.offset_days),
          subject_template: rule.subject_template,
          body_template: rule.body_template ?? '',
          is_active: rule.is_active,
        }
      : blank)
  }, [open, rule, blank])

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  // Derive a stable key from the name for new rules.
  function onNameChange(value: string) {
    setForm((f) => ({
      ...f,
      name: value,
      rule_key: rule ? f.rule_key : value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40),
    }))
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await saveReminderRule({
      ...form,
      offset_days: Number(form.offset_days),
    }, rule?.id)

    setPending(false)
    if (!result.ok) { setError(result.error); return }

    toast.success(result.message ?? 'Saved.')
    onOpenChange(false)
    router.refresh()
  }

  const offset = Number(form.offset_days) || 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{rule ? 'Edit reminder rule' : 'New reminder rule'}</DialogTitle>
          <DialogDescription>
            Negative numbers fire before the due date, positive ones after.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Rule name *</Label>
            <Input
              id="name" required value={form.name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Three days before due"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="offset">Offset from due date *</Label>
              <Input
                id="offset" type="number" required min={-120} max={365} className="tabular"
                value={form.offset_days} onChange={(e) => set('offset_days', e.target.value)}
              />
              <p className="text-muted-foreground text-[12px]">
                {offset === 0 ? 'Fires on the due date.'
                  : offset < 0 ? `Fires ${Math.abs(offset)} day(s) early.`
                    : `Fires ${offset} day(s) late.`}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="key">Rule key *</Label>
              <Input
                id="key" required value={form.rule_key} disabled={!!rule}
                onChange={(e) => set('rule_key', e.target.value)}
                placeholder="t_minus_3" className="font-mono text-[13px]"
              />
              <p className="text-muted-foreground text-[12px]">
                {rule ? 'Fixed once created — the log keys off it.' : 'Lowercase, digits and underscores.'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="subject">Subject *</Label>
            <Input
              id="subject" required value={form.subject_template}
              onChange={(e) => set('subject_template', e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="body">Body override</Label>
            <Textarea
              id="body" rows={4} value={form.body_template}
              onChange={(e) => set('body_template', e.target.value)}
              placeholder="Leave blank to use the branded default template."
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
            <div>
              <p className="text-[13px] font-medium">Active</p>
              <p className="text-muted-foreground text-[12px]">Inactive rules are skipped by the sweep.</p>
            </div>
            <Switch checked={form.is_active} onCheckedChange={(v) => set('is_active', v)} />
          </div>

          {error && <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {rule ? 'Save rule' : 'Add rule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
