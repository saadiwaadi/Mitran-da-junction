import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/authContext'
import { ScanlineOverlay } from './components/ScanlineOverlay'
import { NotificationStack } from './components/NotificationStack'
import { ConfirmDialogHost } from './components/ConfirmDialogHost'
import { DPadNav } from './components/DPadNav'
import { LoginScreen } from './screens/LoginScreen'
import { TripListScreen } from './screens/TripListScreen'
import { TripDetailScreen } from './screens/TripDetailScreen'
import { ChipaCreateScreen } from './screens/ChipaCreateScreen'
import { ChipaDetailScreen } from './screens/ChipaDetailScreen'
import { BalancesScreen } from './screens/BalancesScreen'
import { SettlementsScreen } from './screens/SettlementsScreen'

function AppShell() {
  const { loading, currentUser } = useAuth()

  if (loading) {
    return (
      <div className="app-content" style={{ paddingTop: 60, textAlign: 'center' }}>
        <p style={{ fontFamily: 'var(--font-pixel)', fontSize: 12 }}>LOADING...</p>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <ScanlineOverlay />
      <NotificationStack />
      <ConfirmDialogHost />
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/trips" element={<TripListScreen />} />
        <Route path="/trips/:tripId" element={<TripDetailScreen />} />
        <Route path="/trips/:tripId/chipas/new" element={<ChipaCreateScreen />} />
        <Route path="/trips/:tripId/chipas/:chipaId" element={<ChipaDetailScreen />} />
        <Route path="/balances" element={<BalancesScreen />} />
        <Route path="/settlements" element={<SettlementsScreen />} />
        <Route path="*" element={<Navigate to={currentUser ? '/trips' : '/login'} replace />} />
      </Routes>
      {currentUser && <DPadNav />}
    </div>
  )
}

export function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}
