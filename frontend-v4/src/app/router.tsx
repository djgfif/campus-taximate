import { createBrowserRouter, Navigate } from 'react-router'
import { RedirectWithId, RequireAuth } from './guards'
import { RootLayout } from './RootLayout'
import AccountPage from '@/routes/account'
import HomePage from '@/routes/home'
import LoginPage from '@/routes/login'
import { Placeholder } from '@/routes/placeholder'
import TripPage from '@/routes/trip'
import TripsPage from '@/routes/trips'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RootLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'request', element: <Placeholder title="동승 요청" back="/" /> },
          { path: 'matching/:requestId', element: <Placeholder title="일행 찾는 중" back="/" /> },
          { path: 'trips', element: <TripsPage /> },
          { path: 'trips/:id', element: <TripPage /> },
          { path: 'trips/:id/chat', element: <Placeholder title="채팅" back /> },
          { path: 'trips/:id/settlement', element: <Placeholder title="정산" back /> },
          { path: 'account', element: <AccountPage /> },
          { path: 'account/payments', element: <Placeholder title="결제수단" back="/account" /> },
          { path: 'account/profile', element: <Placeholder title="프로필" back="/account" /> },
          { path: 'account/cases', element: <Placeholder title="탑승 확인 내역" back="/account" /> },

          // 구 주소 → 새 주소
          { path: 'find', element: <Navigate to="/" replace /> },
          { path: 'app/find', element: <Navigate to="/" replace /> },
          { path: 'rides', element: <Navigate to="/trips" replace /> },
          { path: 'history', element: <Navigate to="/trips" replace /> },
          { path: 'app/trips', element: <Navigate to="/trips" replace /> },
          { path: 'app/trips/:id', element: <RedirectWithId to={(id) => `/trips/${id}`} /> },
          { path: 'parties/:id', element: <RedirectWithId to={(id) => `/trips/${id}`} /> },
          { path: 'messages', element: <Navigate to="/trips" replace /> },
          { path: 'app/messages', element: <Navigate to="/trips" replace /> },
          { path: 'messages/:id', element: <RedirectWithId to={(id) => `/trips/${id}/chat`} /> },
          { path: 'app/messages/:id', element: <RedirectWithId to={(id) => `/trips/${id}/chat`} /> },
          { path: 'me', element: <Navigate to="/account" replace /> },
          { path: 'app/account', element: <Navigate to="/account" replace /> },
          { path: 'app/account/payments', element: <Navigate to="/account/payments" replace /> },
          { path: 'payments', element: <Navigate to="/account/payments" replace /> },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
])
