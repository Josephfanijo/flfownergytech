import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  Image as ImageIcon,
  Video,
  Wrench,
  Home,
  Building2,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import { useAdminAuth } from './AdminAuthContext';
import { supabase } from '../lib/supabase';
import './admin.css';

const NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/projects', label: 'Projects', icon: FolderKanban },
  { to: '/admin/images', label: 'Image Library', icon: ImageIcon },
  { to: '/admin/videos', label: 'Video Library', icon: Video },
  { to: '/admin/services', label: 'Services', icon: Wrench },
  { to: '/admin/homepage', label: 'Homepage Content', icon: Home },
  { to: '/admin/settings', label: 'Website Info', icon: Building2 },
  { to: '/admin/account', label: 'Admin Settings', icon: Settings },
];

export default function AdminLayout() {
  const { adminUser, loading, signOut } = useAdminAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Redirect if unauthenticated
  useEffect(() => {
    if (!loading && !adminUser) {
      navigate('/admin/login', { replace: true });
    }
  }, [loading, adminUser, navigate]);

  // Prevent browser Back button / bfcache from showing admin after logout
  useEffect(() => {
    const handlePageShow = async (e) => {
      if (e.persisted && supabase) {
        const { data } = await supabase.auth.getSession();
        if (!data?.session) {
          navigate('/admin/login', { replace: true });
        }
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [navigate]);

  const handleLogout = async () => {
    await signOut();
    navigate('/admin/login', { replace: true });
  };

  if (loading) {
    return (
      <div className="admin-shell" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: '#324763', fontWeight: 600 }}>Verifying admin session...</p>
      </div>
    );
  }

  if (!adminUser) {
    return null;
  }

  return (
    <div className="admin-shell">
      <div className="admin-layout">
        <div
          className={`admin-overlay ${sidebarOpen ? 'open' : ''}`}
          onClick={() => setSidebarOpen(false)}
        />

        <aside className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div className="admin-sidebar-header">
            <NavLink to="/admin" className="admin-brand" onClick={() => setSidebarOpen(false)}>
              <img src="/images/logo.png" alt="FLOWNERGY" />
              <div>
                <div>FLOWNERGY</div>
                <div style={{ fontSize: '0.7rem', fontWeight: 400, opacity: 0.75 }}>Admin CMS</div>
              </div>
            </NavLink>
            <button
              type="button"
              className="admin-menu-btn"
              style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.25)' }}
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="admin-nav" aria-label="Admin Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `admin-nav-link ${isActive ? 'active' : ''}`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="admin-sidebar-footer">
            <div style={{ fontWeight: 600, color: '#fff', marginBottom: '0.15rem', wordBreak: 'break-all' }}>
              {adminUser.email}
            </div>
            <div style={{ textTransform: 'uppercase', fontSize: '0.7rem', letterSpacing: '0.05em' }}>
              Role: {adminUser.role}
            </div>
          </div>
        </aside>

        <div className="admin-main">
          <header className="admin-topbar">
            <div className="admin-topbar-left">
              <button
                type="button"
                className="admin-menu-btn"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
              <span style={{ fontWeight: 700, color: '#324763', fontSize: '1rem' }}>
                Content Management System
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="admin-btn admin-btn-outline admin-btn-sm"
              >
                <ExternalLink size={14} />
                <span>View Public Site</span>
              </a>
              <button
                type="button"
                onClick={handleLogout}
                className="admin-btn admin-btn-navy admin-btn-sm"
              >
                <LogOut size={14} />
                <span>Sign Out</span>
              </button>
            </div>
          </header>

          <main className="admin-content">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
