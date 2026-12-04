import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { GuestRoute, ProtectedRoute } from './components/auth/ProtectedRoute'
import { AppShell } from './components/layout/AppShell'
import { AuthProvider } from './context/AuthContext'
import { EvaluationDataProvider } from './context/EvaluationDataContext'
import { ThemeProvider } from './context/ThemeContext'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { ProgramDetailPage } from './pages/ProgramDetailPage'
import { CsfFormDetailPage } from './pages/CsfFormDetailPage'
import { LabResponsesPage } from './pages/LabResponsesPage'
import { IsoResponsesPage } from './pages/IsoResponsesPage'
import { CustomerSatisfactionPage } from './pages/CustomerSatisfactionPage'
import { FeedbackFormsPage } from './pages/FeedbackFormsPage'
import { PublicFeedbackPage } from './pages/PublicFeedbackPage'
import { ProgramsPage } from './pages/ProgramsPage'
import { WelcomePage } from './pages/WelcomePage'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <EvaluationDataProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/welcome" element={<WelcomePage />} />
              <Route path="/f/:slug" element={<PublicFeedbackPage />} />
              <Route element={<GuestRoute />}>
                <Route path="/login" element={<LoginPage />} />
              </Route>
              <Route element={<ProtectedRoute />}>
                <Route element={<AppShell />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/forms" element={<FeedbackFormsPage />} />
                  <Route path="/csf" element={<CustomerSatisfactionPage />} />
                  <Route path="/responses" element={<Navigate to="/responses/iso9001" replace />} />
                  <Route path="/responses/:surveyType" element={<IsoResponsesPage />} />
                  <Route path="/csf/:formId" element={<CsfFormDetailPage />} />
                  <Route path="/csf/:formId/laboratory" element={<LabResponsesPage />} />
                  <Route path="/programs" element={<ProgramsPage />} />
                  <Route path="/programs/:programId" element={<ProgramDetailPage />} />
                  <Route path="/evaluations" element={<Navigate to="/" replace />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/welcome" replace />} />
            </Routes>
          </BrowserRouter>
        </EvaluationDataProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
