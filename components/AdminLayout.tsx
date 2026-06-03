'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode, useState } from 'react';

interface AdminLayoutProps {
  children: ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const navItems = [
    { name: 'Dashboard', href: '/admin', icon: '📊' },
    { name: 'Products', href: '/admin/products', icon: '📦' },
    { name: 'Orders', href: '/admin/orders', icon: '🛍️' },
    { name: 'Refunds', href: '/admin/refunds', icon: '💰' },
    { name: 'Users', href: '/admin/users', icon: '👥' },
    { name: 'Chat Conversations', href: '/admin/chat-conversations', icon: '💬' },
  ];

  const isActive = (href: string) => {
    if (href === '/admin') {
      return pathname === href;
    }
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Sidebar */}
      <div 
        style={{ width: isCollapsed ? '80px' : '256px' }}
        className="fixed inset-y-0 left-0 bg-gray-900 text-white transition-all duration-300 ease-in-out z-40"
      >
        {/* Header */}
        <div className="p-6">
          {!isCollapsed && <h1 className="text-2xl font-bold">BAARN Admin</h1>}
          {isCollapsed && <h1 className="text-2xl font-bold text-center">BA</h1>}
        </div>

        {/* Navigation */}
        <nav className="mt-6">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-6 py-3 hover:bg-gray-800 transition ${
                isActive(item.href) ? 'bg-gray-800 border-l-4 border-white' : ''
              } ${isCollapsed ? 'justify-center px-0' : ''}`}
              title={item.name}
            >
              <span className="text-2xl">{item.icon}</span>
              {!isCollapsed && <span className="font-medium">{item.name}</span>}
            </Link>
          ))}
        </nav>

        {/* Bottom Section */}
        <div className="absolute bottom-0 left-0 right-0 border-t border-gray-800">
          {/* Collapse/Expand Button - Subtle & Professional */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="w-full p-3 hover:bg-gray-800 text-gray-400 hover:text-white transition-colors flex items-center justify-center gap-2"
            type="button"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                <span className="text-sm">Collapse</span>
              </>
            )}
          </button>
          
          {/* Back to Store */}
          <Link
            href="/"
            className={`flex items-center gap-3 p-4 text-gray-400 hover:text-white transition ${
              isCollapsed ? 'justify-center' : ''
            }`}
          >
            <span className="text-2xl">🏠</span>
            {!isCollapsed && <span>Back to Store</span>}
          </Link>
        </div>
      </div>

      {/* Main Content */}
      <div 
        style={{ marginLeft: isCollapsed ? '80px' : '256px' }}
        className="transition-all duration-300 ease-in-out p-8"
      >
        {children}
      </div>
    </div>
  );
}
