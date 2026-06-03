import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/admin';

interface AdminRouteLayoutProps {
  children: ReactNode;
}

export default async function AdminRouteLayout({ children }: AdminRouteLayoutProps) {
  await requireAdmin();

  return <>{children}</>;
}
