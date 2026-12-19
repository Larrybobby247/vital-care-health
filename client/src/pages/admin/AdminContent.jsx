import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Pencil, FileText, HelpCircle, LayoutTemplate } from 'lucide-react';
import {
  Card, PageHeader, Button, Input, Select, Field, Textarea, Modal, Alert, Badge, Skeleton, Tabs,
  Table, EmptyState, Disclaimer, StatusBadge
} from '../../components/ui.jsx';
import { api, date, label } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

export function AdminContent() {
  const [tab, setTab] = useState('pages');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pageKey, setPageKey] = useState('');
  const [draft, setDraft] = useState(null);
  const [post, setPost] = useState(null);
  const [faq, setFaq] = useState(null);
  const { can } = useAuth();
  const writable = can('content.write');

  const load = async () => {
    try {
      const d = await api.get('/admin/content');
      setData(d);
      if (!pageKey && d.pages[0]) { setPageKey(d.pages[0].key); setDraft({ ...d.pages[0], form: flatten(d.pages[0].body) }); }
      else if (pageKey) {
        const p = d.pages.find((x) => x.key === pageKey);
        if (p && !draft) setDraft({ ...p, form: flatten(p.body) });
      }
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  function flatten(body = {}) {
    const f = {};
    for (const [k, v] of Object.entries(body)) f[k] = Array.isArray(v) ? v.join('\n') : String(v || '');
    return f;
  }
  function expand(form = {}) {
    const o = {};
    for (const [k, v] of Object.entries(form)) {
      const original = draft?.body?.[k];
      o[k] = Array.isArray(original) ? String(v).split('\n').map((s) => s.trim()).filter(Boolean) : v;
    }
    return o;
  }

  const selectPage = (p) => { setPageKey(p.key); setDraft({ ...p, form: flatten(p.body) }); };

  const savePage = async () => {
    try {
      const r = await api.patch(`/admin/content/${draft.key}`, { title: draft.title, body: expand(draft.form), status: draft.status });
      setNotice(r.message); setDraft(null); setPageKey(''); load();
    } catch (e) { setError(e.message); }
  };

  const savePost = async () => {
    try {
      if (post.id) await api.patch(`/admin/posts/${post.id}`, post);
      else await api.post('/admin/posts', post);
      setNotice('Article saved.'); setPost(null); load();
    } catch (e) { setError(e.message); }
  };
  const deletePost = async (p) => {
    if (!window.confirm(`Delete the article “${p.title}”? This cannot be undone.`)) return;
    try { await api.del(`/admin/posts/${p.id}`); setNotice('Article deleted.'); load(); } catch (e) { setError(e.message); }
  };
  const saveFaq = async () => {
    try {
      if (faq.id) await api.patch(`/admin/faqs/${faq.id}`, faq);
      else await api.post('/admin/faqs', faq);
      setNotice('FAQ saved.'); setFaq(null); load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Website content" sub="Edit public pages, articles and FAQs. Changes appear immediately." />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Card className="p-0 overflow-hidden">
        <Tabs className="px-4" active={tab} onChange={setTab} tabs={[{ key: 'pages', label: 'Pages' }, { key: 'posts', label: 'Articles', count: data?.posts?.length }, { key: 'faqs', label: 'FAQs', count: data?.faqs?.length }]} />
        <div className="p-5">
          {!data ? <Skeleton rows={8} /> : tab === 'pages' && (
            <div className="grid lg:grid-cols-[240px_1fr] gap-5">
              <div className="space-y-1">
                {data.pages.map((p) => (
                  <button key={p.key} onClick={() => selectPage(p)}
                    className={`w-full text-left rounded-lg px-3 py-2 text-[12.5px] ${pageKey === p.key ? 'bg-navy text-white' : 'hover:bg-soft'}`}>
                    <span className="flex items-center gap-1.5"><LayoutTemplate size={13} /> {p.title}</span>
                    <span className={`block text-[10px] mt-0.5 ${pageKey === p.key ? 'text-white/60' : 'text-muted'}`}>{p.key} · {p.status}</span>
                  </button>
                ))}
              </div>
              {draft ? (
                <div className="space-y-3">
                  <div className="grid sm:grid-cols-[1fr_160px] gap-3">
                    <Field label="Page title"><Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
                    <Field label="Status"><Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}><option value="published">Published</option><option value="draft">Draft</option><option value="unpublished">Unpublished</option></Select></Field>
                  </div>
                  {Object.entries(draft.form).map(([k, v]) => (
                    <Field key={k} label={label(k)} hint={Array.isArray(draft.body[k]) ? 'One item per line.' : undefined}>
                      <Textarea value={v} onChange={(e) => setDraft({ ...draft, form: { ...draft.form, [k]: e.target.value } })} className="min-h-[80px] font-[inherit]" />
                    </Field>
                  ))}
                  <div className="flex gap-2"><Button onClick={savePage} disabled={!writable}><Save size={14} /> Save page</Button><Button variant="ghost" onClick={() => { setDraft(null); setPageKey(''); }}>Cancel</Button></div>
                  <Alert tone="info">Content is a starting template. Legal and compliance text needs professional review before production.</Alert>
                </div>
              ) : <EmptyState title="Select a page to edit" />}
            </div>
          )}

          {tab === 'posts' && (
            <div>
              <div className="flex justify-end mb-3"><Button size="sm" onClick={() => setPost({ title: '', excerpt: '', body: '', category: 'Life Insurance Basics', status: 'draft', author: 'Vital Care Health Editorial Team' })} disabled={!writable}><Plus size={14} /> New article</Button></div>
              <Table rows={data.posts} empty="No articles" columns={[
                { key: 'title', header: 'Title', render: (p) => <div><p className="font-semibold text-[12.5px]">{p.title}</p><p className="text-[11px] text-muted">{p.category} · {p.author}</p></div> },
                { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
                { key: 'date', header: 'Published', render: (p) => p.published_at ? date(p.published_at) : '—' },
                { key: 'act', header: '', align: 'right', render: (p) => (
                  <div className="flex gap-1 justify-end">
                    <Button size="sm" variant="outline" onClick={async () => { const d = await api.get(`/public/posts/${p.slug}`).catch(() => null); setPost(d?.post || { ...p, body: '' }); }}><Pencil size={13} /> Edit</Button>
                    <button onClick={() => deletePost(p)} className="p-1.5 text-muted hover:text-danger" aria-label={`Delete ${p.title}`}><Trash2 size={14} /></button>
                  </div>
                ) }
              ]} />
            </div>
          )}

          {tab === 'faqs' && (
            <div>
              <div className="flex justify-end mb-3"><Button size="sm" onClick={() => setFaq({ question: '', answer: '', category: 'General' })} disabled={!writable}><Plus size={14} /> New FAQ</Button></div>
              <div className="space-y-2">
                {data.faqs.map((f) => (
                  <div key={f.id} className="rounded-xl border border-line p-3 flex items-start gap-3">
                    <HelpCircle size={15} className="text-navy mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0"><p className="text-[12.5px] font-semibold">{f.question}</p><p className="text-[11.5px] text-muted line-clamp-2">{f.answer}</p><p className="text-[10.5px] text-muted mt-0.5">{f.category} · {f.published ? 'Published' : 'Hidden'}</p></div>
                    <Button size="sm" variant="outline" onClick={() => setFaq(f)} disabled={!writable}>Edit</Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>

      <Modal open={!!post} onClose={() => setPost(null)} title={post?.id ? 'Edit article' : 'New article'} wide
        footer={<><Button variant="ghost" onClick={() => setPost(null)}>Cancel</Button><Button onClick={savePost} disabled={!writable}>Save article</Button></>}>
        {post && (
          <div className="space-y-3.5">
            <Field label="Title" required><Input value={post.title} onChange={(e) => setPost({ ...post, title: e.target.value })} /></Field>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Category"><Select value={post.category} onChange={(e) => setPost({ ...post, category: e.target.value })}>
                {['Life Insurance Basics', 'Family Protection', 'Understanding Coverage', 'Beneficiaries', 'Insurance Payments', 'Financial Planning', 'Claims and Benefits'].map((c) => <option key={c}>{c}</option>)}
              </Select></Field>
              <Field label="Author"><Input value={post.author || ''} onChange={(e) => setPost({ ...post, author: e.target.value })} /></Field>
              <Field label="Status"><Select value={post.status} onChange={(e) => setPost({ ...post, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option><option value="unpublished">Unpublished</option></Select></Field>
            </div>
            <Field label="Excerpt"><Textarea value={post.excerpt || ''} onChange={(e) => setPost({ ...post, excerpt: e.target.value })} className="min-h-[60px]" /></Field>
            <Field label="Body" hint="Separate paragraphs with a blank line."><Textarea value={post.body || ''} onChange={(e) => setPost({ ...post, body: e.target.value })} className="min-h-[220px]" /></Field>
            <Field label="Image URL (optional)"><Input value={post.image || ''} onChange={(e) => setPost({ ...post, image: e.target.value })} /></Field>
          </div>
        )}
      </Modal>

      <Modal open={!!faq} onClose={() => setFaq(null)} title={faq?.id ? 'Edit FAQ' : 'New FAQ'}
        footer={<><Button variant="ghost" onClick={() => setFaq(null)}>Cancel</Button><Button onClick={saveFaq} disabled={!writable}>Save FAQ</Button></>}>
        {faq && (
          <div className="space-y-3.5">
            <Field label="Question" required><Input value={faq.question} onChange={(e) => setFaq({ ...faq, question: e.target.value })} /></Field>
            <Field label="Answer" required><Textarea value={faq.answer} onChange={(e) => setFaq({ ...faq, answer: e.target.value })} className="min-h-[120px]" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category"><Input value={faq.category} onChange={(e) => setFaq({ ...faq, category: e.target.value })} /></Field>
              <Field label="Visibility"><Select value={String(faq.published ?? 1)} onChange={(e) => setFaq({ ...faq, published: e.target.value === '1' })}><option value="1">Published</option><option value="0">Hidden</option></Select></Field>
            </div>
          </div>
        )}
      </Modal>
      <Disclaimer className="mt-4">Testimonials remain empty until real, verified customer statements are supplied. Do not publish invented reviews.</Disclaimer>
    </div>
  );
}
