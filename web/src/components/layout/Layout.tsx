import { Outlet } from 'react-router-dom';
import { Toaster } from '../Toaster';
import { NavBar } from './NavBar';

export function Layout() {
  return (
    <div className="min-h-screen bg-bg text-text">
      <NavBar />
      <Toaster />
      <main className="mx-auto max-w-[1280px] px-4 py-6 lg:px-6">
        <Outlet />
      </main>
    </div>
  );
}
