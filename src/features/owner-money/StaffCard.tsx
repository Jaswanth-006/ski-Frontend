import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { useCreateStaffV1StaffPost, useUpdateStaffV1StaffStaffIdPut } from '@/api/generated/money/money'
import type { StaffOut } from '@/api/generated/model'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { detailOf, NO_ANSWER } from '@/lib/apiError'

const day = (iso: string) => iso.split('-').reverse().join('-')

export function StaffCard({ staff }: { staff: StaffOut[] }) {
  // null: closed, 'new': adding, otherwise the person being changed.
  const [editing, setEditing] = useState<StaffOut | 'new' | null>(null)
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Staff"
        hint="For salaries and advances"
        className="pb-3"
        right={
          <Button variant="ghost" className="h-8 px-2.5 text-[12.5px]" onClick={() => setEditing('new')}>
            <Plus size={14} /> Add staff
          </Button>
        }
      />
      {staff.length === 0 ? (
        <p className="px-[18px] pb-6 text-[13px] text-muted">No staff yet. Add a person to pay a salary or give an advance.</p>
      ) : (
        <DataTable
          columns={[
            { key: 'name', header: 'Name', render: (s) => <span className={s.is_active ? 'text-ink' : 'text-muted'}>{s.name}{s.is_active ? '' : ' (left)'}</span> },
            { key: 'salary', header: 'Monthly ₹', numeric: true, render: (s) => (s.monthly_salary ? <Money value={Number(s.monthly_salary)} exact bare /> : '—') },
            { key: 'advance', header: 'Owes ₹', numeric: true, render: (s) => <Money value={Number(s.advance_balance)} exact bare /> },
            { key: 'paid', header: 'Last salary', render: (s) => (s.last_salary_date ? day(s.last_salary_date) : '—') },
            {
              key: 'edit',
              header: '',
              render: (s) => (
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Change ${s.name}`} onClick={() => setEditing(s)}>
                  <Pencil size={14} />
                </Button>
              ),
            },
          ]}
          data={staff}
          getRowKey={(s) => s.id}
        />
      )}
      {editing ? <StaffDialog key={editing === 'new' ? 'new' : editing.id} person={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
    </Card>
  )
}

function StaffDialog({ person, onClose }: { person: StaffOut | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(person?.name ?? '')
  const [salary, setSalary] = useState(person?.monthly_salary ? String(Number(person.monthly_salary)) : '')
  const [isActive, setIsActive] = useState(person?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  const create = useCreateStaffV1StaffPost()
  const update = useUpdateStaffV1StaffStaffIdPut()
  const isSaving = create.isPending || update.isPending

  const save = async () => {
    setError(null)
    const data = { name: name.trim(), monthly_salary: Number(salary) > 0 ? Number(salary) : undefined }
    let res: { status: number; data: unknown }
    try {
      res = person
        ? await update.mutateAsync({ staffId: person.id, data: { ...data, is_active: isActive } })
        : await create.mutateAsync({ data })
    } catch {
      return setError(NO_ANSWER)
    }
    if (res.status >= 300) return setError(detailOf(res.data, 'Could not save this person.'))
    await queryClient.invalidateQueries()
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={person ? 'Change staff' : 'Add staff'}>
      <div className="flex flex-col gap-3.5">
        <div>
          <label htmlFor="s-name" className="mb-1.5 block text-[12.5px] font-medium text-ink">Name</label>
          <Input id="s-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="s-salary" className="mb-1.5 block text-[12.5px] font-medium text-ink">Monthly salary ₹ (optional)</label>
          <Input id="s-salary" type="number" min={0} className="num" value={salary} onChange={(e) => setSalary(e.target.value)} />
        </div>
        {person ? (
          <label className="flex items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Still works here
          </label>
        ) : null}
        {error ? <div role="alert" className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={isSaving || !name.trim()}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
