import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { AdminRoute, ProtectedRoute } from './components/ProtectedRoute';
import { AlbumPage } from './pages/AlbumPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { RouteErrorPage } from './pages/RouteErrorPage';
import { SearchPage } from './pages/SearchPage';
import { SignupPage } from './pages/SignupPage';
import { TrackPage } from './pages/TrackPage';

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage />, errorElement: <RouteErrorPage /> },
      { path: 'search', element: <SearchPage />, errorElement: <RouteErrorPage /> },
      { path: 'album/:id', element: <AlbumPage />, errorElement: <RouteErrorPage /> },
      { path: 'track/:id', element: <TrackPage />, errorElement: <RouteErrorPage /> },
      { path: 'artist/:id', element: <ComingSoonPage title="Artist" />, errorElement: <RouteErrorPage /> },
      { path: 'login', element: <LoginPage />, errorElement: <RouteErrorPage /> },
      { path: 'signup', element: <SignupPage />, errorElement: <RouteErrorPage /> },
      { path: 'cart', element: <CartPage />, errorElement: <RouteErrorPage /> },
      {
        path: 'checkout',
        element: (
          <ProtectedRoute>
            <CheckoutPage />
          </ProtectedRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'order/:id/confirmation',
        element: (
          <ProtectedRoute>
            <OrderConfirmationPage />
          </ProtectedRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'library',
        element: (
          <ProtectedRoute>
            <ComingSoonPage title="My library" />
          </ProtectedRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'orders',
        element: (
          <ProtectedRoute>
            <ComingSoonPage title="Orders" />
          </ProtectedRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'orders/:id',
        element: (
          <ProtectedRoute>
            <ComingSoonPage title="Order receipt" />
          </ProtectedRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'wishlist',
        element: (
          <ProtectedRoute>
            <ComingSoonPage title="Wishlist" />
          </ProtectedRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'admin',
        element: (
          <AdminRoute>
            <ComingSoonPage title="Admin dashboard" />
          </AdminRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'admin/albums',
        element: (
          <AdminRoute>
            <ComingSoonPage title="Admin albums" />
          </AdminRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'admin/albums/new',
        element: (
          <AdminRoute>
            <ComingSoonPage title="New album" />
          </AdminRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      {
        path: 'admin/albums/:id',
        element: (
          <AdminRoute>
            <ComingSoonPage title="Edit album" />
          </AdminRoute>
        ),
        errorElement: <RouteErrorPage />,
      },
      { path: '*', element: <NotFoundPage />, errorElement: <RouteErrorPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
