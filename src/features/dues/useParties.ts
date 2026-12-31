import { useListCustomersV1CustomersGet } from '@/api/generated/customers/customers'
import { useListUsersV1UsersGet } from '@/api/generated/users/users'

/** Everyone who can owe money or empties; the value says which kind they are. */
export function useParties() {
  const customers = useListCustomersV1CustomersGet({ active_only: true })
  const boys = useListUsersV1UsersGet({ role: 'delivery', active: true })
  return [
    ...(boys.data?.status === 200 ? boys.data.data : []).map((u) => ({ value: `delivery:${u.id}`, label: `${u.name} (delivery)` })),
    ...(customers.data?.status === 200 ? customers.data.data : []).map((c) => ({ value: `customer:${c.id}`, label: c.name })),
  ]
}
