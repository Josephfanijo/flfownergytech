import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AdminAuthProvider } from './AdminAuthContext';
import AdminLogin from './AdminLogin';
import AdminLayout from './AdminLayout';
import OverviewPage from './pages/OverviewPage';
import ProjectsPage from './pages/ProjectsPage';
import MediaLibraryPage from './pages/MediaLibraryPage';
import ServicesPage from './pages/ServicesPage';
import HomepagePage from './pages/HomepagePage';
import WebsiteInfoPage from './pages/WebsiteInfoPage';
import AdminAccountPage from './pages/AdminAccountPage';

export default function AdminRouter() {
  // Ensure search engines never index /admin pages
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="login" element={<AdminLogin />} />
        <Route element={<AdminLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="images" element={<MediaLibraryPage key="images" mediaType="image" />} />
          <Route path="videos" element={<MediaLibraryPage key="videos" mediaType="video" />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="homepage" element={<HomepagePage />} />
          <Route path="settings" element={<WebsiteInfoPage />} />
          <Route path="account" element={<AdminAccountPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminAuthProvider>
  );
}
