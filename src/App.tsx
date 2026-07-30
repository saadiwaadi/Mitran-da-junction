import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/authContext'
import { ScanlineOverlay } from './components/ScanlineOverlay'
import { BootSequence } from './components/BootSequence'
import { NotificationStack } from './components/NotificationStack'
import { ConfirmDialogHost } from './components/ConfirmDialogHost'
import { DPadNav } from './components/DPadNav'
import { PersistentHeader } from './components/PersistentHeader'
import { LoginScreen } from './screens/LoginScreen'
import { DashboardScreen } from './screens/DashboardScreen'
import { TripListScreen } from './screens/TripListScreen'
import { TripDetailScreen } from './screens/TripDetailScreen'
import { KharchaCreateScreen } from './screens/KharchaCreateScreen'
import { KharchaDetailScreen } from './screens/KharchaDetailScreen'
import { BalancesScreen } from './screens/BalancesScreen'
import { SettlementsScreen } from './screens/SettlementsScreen'
import { PetitionsHomeScreen } from './screens/PetitionsHomeScreen'
import { TripSuggestionBoardScreen } from './screens/TripSuggestionBoardScreen'
import { AddMemberPetitionScreen } from './screens/AddMemberPetitionScreen'
import { MoneyBackPetitionScreen } from './screens/MoneyBackPetitionScreen'
import { ListsHomeScreen } from './screens/ListsHomeScreen'
import { ListCategoryScreen } from './screens/ListCategoryScreen'
import { ListBranchScreen } from './screens/ListBranchScreen'
import { ProfileScreen } from './screens/ProfileScreen'
import { GroupManagementScreen } from './screens/GroupManagementScreen'
import { GroupMemberAddPetitionScreen } from './screens/GroupMemberAddPetitionScreen'
import { GroupGovernanceChangePetitionScreen } from './screens/GroupGovernanceChangePetitionScreen'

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
      <BootSequence />
      <NotificationStack />
      <ConfirmDialogHost />
      {currentUser && <PersistentHeader />}
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/dashboard" element={<DashboardScreen />} />
        <Route path="/trips" element={<TripListScreen />} />
        <Route path="/trips/:tripId" element={<TripDetailScreen />} />
        <Route path="/trips/:tripId/kharchas/new" element={<KharchaCreateScreen />} />
        <Route path="/trips/:tripId/kharchas/:kharchaId" element={<KharchaDetailScreen />} />
        <Route path="/balances" element={<BalancesScreen />} />
        <Route path="/settlements" element={<SettlementsScreen />} />
        <Route path="/petitions" element={<PetitionsHomeScreen />} />
        <Route path="/petitions/trip-suggestions/:petitionId" element={<TripSuggestionBoardScreen />} />
        <Route path="/petitions/add-member/:petitionId" element={<AddMemberPetitionScreen />} />
        <Route path="/petitions/money-back/:petitionId" element={<MoneyBackPetitionScreen />} />
        <Route path="/petitions/member-add/:petitionId" element={<GroupMemberAddPetitionScreen />} />
        <Route path="/petitions/governance-change/:petitionId" element={<GroupGovernanceChangePetitionScreen />} />
        <Route path="/groups" element={<GroupManagementScreen />} />
        <Route path="/lists" element={<ListsHomeScreen />} />
        <Route path="/lists/:categoryId" element={<ListCategoryScreen />} />
        <Route path="/lists/:categoryId/:branchId" element={<ListBranchScreen />} />
        <Route path="/profile" element={<ProfileScreen />} />
        <Route path="*" element={<Navigate to={currentUser ? '/dashboard' : '/login'} replace />} />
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
