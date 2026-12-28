import React, { useEffect, useState, useCallback } from 'react';
import { Upload, Trash2, Edit2, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { clearCmsCache } from '../../services/cmsData';
import { validateAndUploadMedia, logAdminAction } from '../utils/mediaUpload';

const CATEGORIES = [
  { value: 'all', label: 'All Categories' },
  { value: 'electrical-installation', label: 'Electrical Installation' },
  { value: 'solar-energy', label: 'Solar Energy' },
  { value: 'cctv-security', label: 'CCTV & Security Systems' },
  { value: 'property-management', label: 'Property Management' },
  { value: 'general', label: 'General / Website' },
];

export default function MediaLibraryPage({ mediaType = 'image' }) {
  const isVideo = mediaType === 'video';
  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState('all');
  const [filterProj, setFilterProj] = useState('all');

  const [uploadCat, setUploadCat] = useState('solar-energy');
  const [uploadProj, setUploadProj] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState([]);

  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadData = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [mediaRes, projRes] = await Promise.all([
      supabase
        .from('media')
        .select('*')
        .eq('type', mediaType)
        .order('created_at', { ascending: false }),
      supabase.from('projects').select('id, title, category_slug').is('deleted_at', null).order('title'),
    ]);
    setItems(mediaRes.data || []);
    setProjects(projRes.data || []);
    setLoading(false);
  }, [mediaType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMultiUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    setUploadResults([]);
    const results = [];

    for (const file of files) {
      try {
        await validateAndUploadMedia({
          file,
          categorySlug: uploadCat,
          projectId: uploadProj || null,
          status: 'published',
        });
        results.push({ name: file.name, ok: true, msg: 'Uploaded' });
      } catch (err) {
        results.push({ name: file.name, ok: false, msg: err.message });
      }
    }

    setUploadResults(results);
    setUploading(false);
    e.target.value = '';
    await loadData();
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingItem || !supabase) return;
    const { error } = await supabase
      .from('media')
      .update({
        title: editingItem.title,
        description: editingItem.description,
        alt_text: editingItem.alt_text,
        category_slug: editingItem.category_slug,
        project_id: editingItem.project_id || null,
        status: editingItem.status,
      })
      .eq('id', editingItem.id);

    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }
    clearCmsCache();
    await logAdminAction('update_media', 'media', editingItem.id, { title: editingItem.title });
    setFeedback({ type: 'success', text: 'Media updated successfully.' });
    setEditingItem(null);
    loadData();
  };

  const handleReplaceFile = async (item, e) => {
    const file = e.target.files?.[0];
    if (!file || !supabase) return;
    try {
      const uploaded = await validateAndUploadMedia({
        file,
        categorySlug: item.category_slug || 'general',
        projectId: item.project_id || null,
        title: item.title,
        description: item.description,
        altText: item.alt_text,
        status: item.status,
      });

      // Point existing item's URL/path to new file? Better: update existing row's storage_path & public_url so FKs stay intact, then remove temp row
      const oldPath = item.storage_path;
      await supabase
        .from('media')
        .update({
          storage_path: uploaded.storage_path,
          public_url: uploaded.public_url,
          filename: uploaded.filename,
          size_bytes: uploaded.size_bytes,
          mime_type: uploaded.mime_type,
          width: uploaded.width,
          height: uploaded.height,
        })
        .eq('id', item.id);

      await supabase.from('media').delete().eq('id', uploaded.id);
      if (oldPath && !oldPath.startsWith('legacy/')) {
        await supabase.storage.from('site-media').remove([oldPath]);
      }

      clearCmsCache();
      await logAdminAction('replace_media', 'media', item.id, { filename: file.name });
      setFeedback({ type: 'success', text: 'File replaced successfully.' });
      loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
    e.target.value = '';
  };

  const requestDelete = async (item) => {
    setDeleteError('');
    setDeleteTarget(item);
    if (!supabase) return;

    // Check dependencies: project cover, service cover, homepage slide
    const [projCov, srvCov, slideRef] = await Promise.all([
      supabase.from('projects').select('id, title').eq('cover_media_id', item.id),
      supabase.from('services').select('id, title').eq('cover_media_id', item.id),
      supabase.from('homepage_slides').select('id').eq('media_id', item.id),
    ]);

    const blockers = [];
    if (projCov.data?.length) blockers.push(`Project cover: ${projCov.data.map((p) => p.title).join(', ')}`);
    if (srvCov.data?.length) blockers.push(`Service cover: ${srvCov.data.map((s) => s.title).join(', ')}`);
    if (slideRef.data?.length) blockers.push('Active Homepage Hero Slideshow');

    if (blockers.length > 0) {
      setDeleteError(`Cannot delete: this ${mediaType} is currently used by ${blockers.join('; ')}. Please choose a replacement there first.`);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteError || !supabase) return;
    const { error } = await supabase.from('media').delete().eq('id', deleteTarget.id);
    if (error) {
      setDeleteError(error.message);
      return;
    }
    if (deleteTarget.storage_path && !deleteTarget.storage_path.startsWith('legacy/')) {
      await supabase.storage.from('site-media').remove([deleteTarget.storage_path]);
    }
    clearCmsCache();
    await logAdminAction('delete_media', 'media', deleteTarget.id, { filename: deleteTarget.filename });
    setDeleteTarget(null);
    setFeedback({ type: 'success', text: `${isVideo ? 'Video' : 'Image'} deleted.` });
    loadData();
  };

  const filtered = items.filter((item) => {
    if (filterCat !== 'all' && item.category_slug !== filterCat) return false;
    if (filterProj !== 'all' && item.project_id !== filterProj) return false;
    return true;
  });

  return (
    <div>
      <div style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', color: '#324763', margin: '0 0 0.2rem' }}>
            {isVideo ? 'Video Library' : 'Image Library'}
          </h1>
          <p style={{ color: '#64748B', margin: 0, fontSize: '0.88rem' }}>
            {isVideo
              ? 'Upload MP4 or WebM videos (max 50 MB each) and assign them to projects or services.'
              : 'Upload JPG, PNG, or WebP photos (max 10 MB each; automatically resized & converted to WebP).'}
          </p>
        </div>
      </div>

      {feedback.text && (
        <div className={`admin-alert ${feedback.type === 'error' ? 'admin-alert-error' : 'admin-alert-success'}`}>
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Upload Box */}
      <div className="admin-card" style={{ marginBottom: '1.25rem' }}>
        <h2 style={{ fontSize: '1.05rem', color: '#324763', margin: '0 0 0.85rem' }}>
          Upload {isVideo ? 'Videos' : 'Images'}
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
          <div>
            <label className="admin-label">Category</label>
            <select className="admin-select" value={uploadCat} onChange={(e) => setUploadCat(e.target.value)}>
              {CATEGORIES.filter((c) => c.value !== 'all').map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="admin-label">Assign to Project (Optional)</label>
            <select className="admin-select" value={uploadProj} onChange={(e) => setUploadProj(e.target.value)}>
              <option value="">— None —</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <label className="admin-btn admin-btn-primary" style={{ width: '100%', cursor: uploading ? 'wait' : 'pointer' }}>
              <Upload size={16} />
              <span>{uploading ? 'Uploading...' : `Select ${isVideo ? 'Video(s)' : 'Image(s)'}`}</span>
              <input
                type="file"
                multiple
                accept={isVideo ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'}
                onChange={handleMultiUpload}
                disabled={uploading}
                style={{ display: 'none' }}
              />
            </label>
          </div>
        </div>

        {uploadResults.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.84rem' }}>
            {uploadResults.map((r, i) => (
              <div key={i} style={{ color: r.ok ? '#166534' : '#991B1B' }}>
                {r.ok ? '✓' : '✕'} <strong>{r.name}</strong>: {r.msg}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="admin-card" style={{ marginBottom: '1.25rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ minWidth: '200px' }}>
          <select className="admin-select" value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
        <div style={{ minWidth: '220px' }}>
          <select className="admin-select" value={filterProj} onChange={(e) => setFilterProj(e.target.value)}>
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>
        <span style={{ fontSize: '0.85rem', color: '#64748B', marginLeft: 'auto' }}>
          Showing {filtered.length} {isVideo ? 'videos' : 'images'}
        </span>
      </div>

      {loading ? (
        <p>Loading media...</p>
      ) : (
        <div className="admin-media-grid">
          {filtered.map((item) => (
            <div key={item.id} className="admin-card" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div style={{ aspectRatio: '16/10', backgroundColor: '#0F172A', borderRadius: '8px', overflow: 'hidden' }}>
                {isVideo ? (
                  <video
                    src={item.public_url}
                    poster={item.poster_url || undefined}
                    controls
                    preload="metadata"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <img
                    src={item.public_url}
                    alt={item.alt_text || item.title || 'Media'}
                    loading="lazy"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                )}
              </div>

              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#324763', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {item.title || item.filename || 'Untitled'}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
                <span className={`admin-badge ${item.status === 'published' ? 'admin-badge-published' : 'admin-badge-draft'}`}>
                  {item.status}
                </span>
                <span style={{ color: '#64748B' }}>{item.category_slug}</span>
              </div>

              <div style={{ display: 'flex', gap: '0.4rem', marginTop: 'auto' }}>
                <button
                  type="button"
                  className="admin-btn admin-btn-outline admin-btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => setEditingItem({ ...item })}
                >
                  <Edit2 size={13} /> Edit
                </button>
                <label className="admin-btn admin-btn-outline admin-btn-sm" title="Replace file" style={{ cursor: 'pointer' }}>
                  <RefreshCw size={13} />
                  <input
                    type="file"
                    accept={isVideo ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'}
                    onChange={(e) => handleReplaceFile(item, e)}
                    style={{ display: 'none' }}
                  />
                </label>
                <button
                  type="button"
                  className="admin-btn admin-btn-danger admin-btn-sm"
                  onClick={() => requestDelete(item)}
                  title="Delete"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Modal */}
      {editingItem && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal">
            <h2 style={{ margin: '0 0 1rem', color: '#324763', fontSize: '1.2rem' }}>Edit Media Details</h2>
            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label className="admin-label">Title</label>
                <input
                  className="admin-input"
                  value={editingItem.title || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                />
              </div>
              <div>
                <label className="admin-label">Alt Text (for accessibility & SEO)</label>
                <input
                  className="admin-input"
                  value={editingItem.alt_text || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, alt_text: e.target.value })}
                />
              </div>
              <div>
                <label className="admin-label">Description</label>
                <textarea
                  className="admin-textarea"
                  rows={3}
                  value={editingItem.description || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="admin-label">Category</label>
                  <select
                    className="admin-select"
                    value={editingItem.category_slug || 'general'}
                    onChange={(e) => setEditingItem({ ...editingItem, category_slug: e.target.value })}
                  >
                    {CATEGORIES.filter((c) => c.value !== 'all').map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="admin-label">Status</label>
                  <select
                    className="admin-select"
                    value={editingItem.status}
                    onChange={(e) => setEditingItem({ ...editingItem, status: e.target.value })}
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft (Hidden)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="admin-label">Assigned Project</label>
                <select
                  className="admin-select"
                  value={editingItem.project_id || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, project_id: e.target.value || null })}
                >
                  <option value="">— None —</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button type="button" className="admin-btn admin-btn-outline" onClick={() => setEditingItem(null)}>
                  Cancel
                </button>
                <button type="submit" className="admin-btn admin-btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal" style={{ maxWidth: '460px' }}>
            <h2 style={{ margin: '0 0 0.75rem', color: '#324763', fontSize: '1.15rem' }}>
              Confirm Delete {isVideo ? 'Video' : 'Image'}
            </h2>
            {deleteError ? (
              <div className="admin-alert admin-alert-error">
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <span>{deleteError}</span>
              </div>
            ) : (
              <p style={{ fontSize: '0.9rem', color: '#475569' }}>
                Are you sure you want to permanently delete <strong>{deleteTarget.title || deleteTarget.filename}</strong>?
              </p>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '1rem' }}>
              <button type="button" className="admin-btn admin-btn-outline" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              {!deleteError && (
                <button type="button" className="admin-btn admin-btn-danger" onClick={confirmDelete}>
                  Delete Permanently
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
