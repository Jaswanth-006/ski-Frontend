import { useState } from 'react'
import { useListHoldingsV1HoldingsGet } from '@/api/generated/holdings/holdings'
import type { HoldingOut } from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { StatusPill } from '@/components/app/StatusPill'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { AddHolding } from './AddHolding'
import { DepreciationCard } from './DepreciationCard'
import { HoldingDialog } from './HoldingDialog'

const GROUPS: { kind: HoldingOut['kind']; title: string; hint: string; value: string }[] = [
  { kind: 'asset', title: 'Vehicles and equipment', hint: 'What you own and use for years', value: 'Worth now ₹' },
  { kind: 'loan', title: 'Loans', hint: 'What you still have to pay back', value: 'Still owed ₹' },
  { kind: 'deposit', title: 'Deposits given', hint: 'Your money, kept with someone else', value: 'With them ₹' },
]

/** Things that stay for years: what they are worth, what is owed, and how they changed. */
export function HoldingsPage() {
  const [openId, setOpenId] = useState<string | null>(null)
  const query = useListHoldingsV1HoldingsGet()
  const all = query.data?.status === 200 ? query.data.data : []

  return (
    <AppShell title="Vehicles & Loans" subtitle="Vehicles, equipment, loans and deposits">
      <AddHolding />
      {GROUPS.map((group) => {
        const rows = all.filter((h) => h.kind === group.kind)
        return (
          <Card key={group.kind} className="overflow-hidden">
            <CardHeader title={group.title} hint={group.hint} className="pb-3" />
            {rows.length === 0 ? (
              <p className="px-[18px] pb-5 text-[13px] text-muted">{query.isLoading ? 'Loading…' : 'None added.'}</p>
            ) : (
              <DataTable
                columns={[
                  {
                    key: 'name',
                    header: 'Name',
                    render: (h) => (
                      <span className="flex items-center gap-2">
                        {h.name}
                        {h.closed_on ? <StatusPill variant="ok" size="sm">Closed</StatusPill> : null}
                      </span>
                    ),
                  },
                  { key: 'rate', header: 'Loses value a year', numeric: true, render: (h) => (h.depreciation_rate == null ? '—' : `${Number(h.depreciation_rate)}%`) },
                  { key: 'balance', header: group.value, numeric: true, render: (h) => <Money value={Number(h.balance)} exact bare /> },
                  {
                    key: 'open',
                    header: '',
                    render: (h) => (
                      <div className="flex justify-end">
                        <Button variant="ghost" className="h-8 px-3 text-[12px]" aria-label={`Open ${h.name}`} onClick={() => setOpenId(h.id)}>Open</Button>
                      </div>
                    ),
                  },
                ]}
                data={rows}
                getRowKey={(h) => h.id}
                footer={['Total', '', <Money key="t" value={rows.reduce((sum, h) => sum + Number(h.balance), 0)} exact bare />, '']}
              />
            )}
          </Card>
        )
      })}
      <DepreciationCard />
      {openId ? <HoldingDialog key={openId} id={openId} loans={all.filter((h) => h.kind === 'loan' && !h.closed_on)} onClose={() => setOpenId(null)} /> : null}
    </AppShell>
  )
}
