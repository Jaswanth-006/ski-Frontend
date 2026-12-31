import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { RoleGuard } from '@/auth/RoleGuard'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { AccountingPage } from '@/features/accounting/AccountingPage'
import { BankMatchingPage } from '@/features/bank-matching/BankMatchingPage'
import { ChequesPage } from '@/features/cheques/ChequesPage'
import { OwnerMoneyPage } from '@/features/owner-money/OwnerMoneyPage'
import { AlertsPage } from '@/features/alerts/AlertsPage'
import { AuditPage } from '@/features/audit/AuditPage'
import { BalancePage } from '@/features/balance/BalancePage'
import { BankingPage } from '@/features/banking/BankingPage'
import { CashierBoxPage } from '@/features/cashier-box/CashierBoxPage'
import { CatalogPage } from '@/features/catalog/CatalogPage'
import { CorrectionsPage } from '@/features/corrections/CorrectionsPage'
import { DaySheetPage } from '@/features/day-sheet/DaySheetPage'
import { DepositsPage } from '@/features/deposits/DepositsPage'
import { ExpensesPage } from '@/features/expenses/ExpensesPage'
import { DuesPage } from '@/features/dues/DuesPage'
import { HoldingsPage } from '@/features/holdings/HoldingsPage'
import { GstPage } from '@/features/gst/GstPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { MonthSheetPage } from '@/features/month-sheet/MonthSheetPage'
import { PeoplePage } from '@/features/people/PeoplePage'
import { PurchasePage } from '@/features/purchase/PurchasePage'
import { DeliveryStatementPage } from '@/features/reports/DeliveryStatementPage'
import { DepositLedgerPage } from '@/features/reports/DepositLedgerPage'
import { ExpenseItemPage } from '@/features/reports/ExpenseItemPage'
import { ReturnsPage } from '@/features/returns/ReturnsPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { SalesEntryPage } from '@/features/sales/SalesEntryPage'
import { UsersPage } from '@/features/users/UsersPage'

const OFFICE_AND_OWNER = ['super_admin', 'office_admin']
const OWNER_ONLY = ['super_admin']

/** Route table with role gating (02-FRONTEND-PRD §4). Web is for owner + office staff. */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <DashboardPage />
          </RoleGuard>
        }
      />

      {/* Daily operations — owner + office */}
      <Route
        path="/purchase"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <PurchasePage />
          </RoleGuard>
        }
      />
      <Route path="/stock" element={<Navigate to="/purchase" replace />} />
      <Route
        path="/sales/new"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <SalesEntryPage />
          </RoleGuard>
        }
      />
      <Route path="/sales" element={<InvoicesRedirect />} />
      <Route
        path="/day-sheet"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <DaySheetPage />
          </RoleGuard>
        }
      />
      <Route
        path="/month-sheet"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <MonthSheetPage />
          </RoleGuard>
        }
      />
      <Route
        path="/expenses"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <ExpensesPage />
          </RoleGuard>
        }
      />
      <Route
        path="/deposits"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <DepositsPage />
          </RoleGuard>
        }
      />
      <Route
        path="/cheques"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <ChequesPage />
          </RoleGuard>
        }
      />
      <Route
        path="/people"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <PeoplePage />
          </RoleGuard>
        }
      />
      <Route path="/credit" element={<Navigate to="/people" replace />} />
      <Route
        path="/returns"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <ReturnsPage />
          </RoleGuard>
        }
      />
      <Route
        path="/dues"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <DuesPage />
          </RoleGuard>
        }
      />
      <Route
        path="/balance"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <BalancePage />
          </RoleGuard>
        }
      />
      <Route path="/delivery-balance" element={<Navigate to="/balance" replace />} />
      <Route
        path="/cashier-box"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <CashierBoxPage />
          </RoleGuard>
        }
      />

      <Route
        path="/alerts"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <AlertsPage />
          </RoleGuard>
        }
      />

      {/* Owner-only */}
      <Route
        path="/accounting"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <AccountingPage />
          </RoleGuard>
        }
      />
      <Route
        path="/owner-money"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <OwnerMoneyPage />
          </RoleGuard>
        }
      />
      <Route
        path="/holdings"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <HoldingsPage />
          </RoleGuard>
        }
      />
      <Route
        path="/gst"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <GstPage />
          </RoleGuard>
        }
      />
      <Route
        path="/bank-matching"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <BankMatchingPage />
          </RoleGuard>
        }
      />
      <Route
        path="/catalog"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <CatalogPage />
          </RoleGuard>
        }
      />
      <Route
        path="/banking"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <BankingPage />
          </RoleGuard>
        }
      />
      <Route
        path="/reports"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <ReportsPage />
          </RoleGuard>
        }
      />
      <Route
        path="/reports/delivery/:deliveryId"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <DeliveryStatementPage />
          </RoleGuard>
        }
      />
      <Route
        path="/reports/expenses/:itemId"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <ExpenseItemPage />
          </RoleGuard>
        }
      />
      <Route
        path="/reports/deposits/:kind/:ref"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <DepositLedgerPage />
          </RoleGuard>
        }
      />
      <Route
        path="/corrections"
        element={
          <RoleGuard allow={OFFICE_AND_OWNER}>
            <CorrectionsPage />
          </RoleGuard>
        }
      />
      <Route
        path="/audit"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <AuditPage />
          </RoleGuard>
        }
      />
      <Route
        path="/users"
        element={
          <RoleGuard allow={OWNER_ONLY}>
            <UsersPage />
          </RoleGuard>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

/** The old Invoices page now lives in Edit entries → Invoices (keeps ?date=). */
function InvoicesRedirect() {
  const [search] = useSearchParams()
  const date = search.get('date')
  return (
    <Navigate to={`/corrections?tab=invoices${date ? `&date=${date}` : ''}`} replace />
  )
}
