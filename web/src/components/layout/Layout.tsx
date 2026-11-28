import clsx from 'clsx';
import { Outlet } from 'react-router-dom';
import { usePlayer } from '../../store/player';
import { CartDrawer } from '../CartDrawer';
import { Player } from '../Player';
import { Toaster } from '../Toaster';
import { NavBar } from './NavBar';

export function Layout() {
  const hasTrack = usePlayer((s) => s.index >= 0 && s.index < s.queue.length);

  return (
    <div className={clsx('min-h-screen bg-bg text-text', hasTrack && 'pb-[56px] sm:pb-[72px]')}>
      <NavBar />
      <Toaster />
      <CartDrawer />
      <main className="mx-auto max-w-[1280px] px-4 py-6 lg:px-6">
        <Outlet />
      </main>
      <Player />
    </div>
  );
}
