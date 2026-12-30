import { createBrowserRouter } from 'react-router'
import { RootLayout } from '@/components/layout/RootLayout'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { SectionPage } from '@/pages/SectionPage'

// Admin is code-split: public visitors never download it.
const admin = () => import('@/pages/admin')

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'guides/:section', element: <SectionPage /> },
      { path: 'rates', lazy: async () => ({ Component: (await import('@/features/rates/RatesPage.tsx')).RatesPage }) },
      { path: 'coverage', lazy: async () => ({ Component: (await import('@/features/coverage/CoveragePage.tsx')).CoveragePage }) },
      { path: 'branches', lazy: async () => ({ Component: (await import('@/features/branches/BranchesPage.tsx')).BranchesPage }) },
      { path: 'areas', lazy: async () => ({ Component: (await import('@/features/areas/AreasPage.tsx')).AreasPage }) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: '/admin',
    lazy: async () => ({ Component: (await admin()).AdminRoot }),
    children: [
      { path: 'login', lazy: async () => ({ Component: (await admin()).LoginPage }) },
      {
        lazy: async () => ({ Component: (await admin()).AdminLayout }),
        children: [
          { index: true, lazy: async () => ({ Component: (await admin()).AdminDashboard }) },
          { path: 'coverage', lazy: async () => ({ Component: (await admin()).AdminCoveragePage }) },
          { path: 'branches', lazy: async () => ({ Component: (await admin()).AdminBranchesPage }) },
          { path: ':section', lazy: async () => ({ Component: (await admin()).AdminCollectionPage }) },
        ],
      },
    ],
  },
])
