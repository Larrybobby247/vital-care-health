import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, User } from 'lucide-react';
import { Card, Badge, SearchBox, LinkButton, Skeleton, Disclaimer } from '../components/ui.jsx';
import { api, date } from '../lib/api.js';

export function ResourcesPage() {
  const [posts, setPosts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/public/posts').then((d) => { setPosts(d.posts); setCategories(d.categories); }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const filtered = posts.filter((p) => (cat === 'All' || p.category === cat) && `${p.title} ${p.excerpt}`.toLowerCase().includes(q.toLowerCase()));
  const featured = filtered[0];

  return (
    <div>
      <section className="bg-soft border-b border-line">
        <div className="container-page py-12 sm:py-14">
          <Badge tone="green">Resource centre</Badge>
          <h1 className="mt-3 text-[34px] sm:text-[44px] font-extrabold leading-tight">Guides for clearer decisions</h1>
          <p className="mt-3 text-[15px] text-muted max-w-2xl">Short, plain-language articles about life insurance, beneficiaries, payments and claims. Educational information only.</p>
          <SearchBox className="mt-5 max-w-md" value={q} onChange={setQ} placeholder="Search articles…" />
        </div>
      </section>

      <section className="container-page py-8">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Article categories">
          {['All', ...categories].map((c) => (
            <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c}
              className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold border transition-colors ${cat === c ? 'bg-navy text-white border-navy' : 'bg-white text-ink/70 border-line hover:border-navy/30'}`}>{c}</button>
          ))}
        </div>

        {loading ? <Card className="p-6 mt-6"><Skeleton rows={8} /></Card> : filtered.length === 0 ? (
          <Card className="p-10 mt-6 text-center"><p className="font-semibold">No articles match your search.</p></Card>
        ) : (
          <>
            {featured && (
              <Link to={`/resources/${featured.slug}`} className="mt-6 block card card-hover overflow-hidden group">
                <div className="grid md:grid-cols-2">
                  <img src={featured.image} alt="" className="h-56 md:h-full w-full object-cover" loading="lazy" />
                  <div className="p-6 flex flex-col justify-center">
                    <Badge tone="green">Featured · {featured.category}</Badge>
                    <h2 className="text-[22px] font-extrabold mt-2.5 leading-snug group-hover:text-green-dark">{featured.title}</h2>
                    <p className="text-[13.5px] text-muted mt-2 leading-relaxed">{featured.excerpt}</p>
                    <p className="text-[11.5px] text-muted mt-3">{date(featured.published_at)} · {featured.read_minutes} min read</p>
                  </div>
                </div>
              </Link>
            )}
            <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.slice(1).map((p) => (
                <Link key={p.slug} to={`/resources/${p.slug}`} className="card card-hover overflow-hidden group">
                  <img src={p.image} alt="" className="h-40 w-full object-cover" loading="lazy" />
                  <div className="p-4">
                    <Badge tone="green">{p.category}</Badge>
                    <h3 className="text-[15px] font-bold mt-2 leading-snug group-hover:text-green-dark">{p.title}</h3>
                    <p className="text-[12.5px] text-muted mt-1.5 line-clamp-2">{p.excerpt}</p>
                    <p className="text-[11px] text-muted mt-3">{date(p.published_at)} · {p.read_minutes} min read</p>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
        <Disclaimer className="mt-10" />
      </section>
    </div>
  );
}

export function ResourceDetail() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setData(null); setError('');
    api.get(`/public/posts/${slug}`).then(setData).catch((e) => setError(e.message));
  }, [slug]);

  if (error) return (
    <div className="container-page py-20 text-center">
      <h1 className="text-2xl font-extrabold">Article not found</h1>
      <p className="text-muted mt-2">{error}</p>
      <LinkButton to="/resources" className="mt-5">Back to resources</LinkButton>
    </div>
  );
  if (!data) return <div className="container-page py-16 max-w-3xl"><Card className="p-8"><Skeleton rows={10} /></Card></div>;

  const { post, related } = data;
  return (
    <article className="container-page py-10 max-w-3xl">
      <Link to="/resources" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-navy"><ArrowLeft size={14} /> All resources</Link>
      <Badge tone="green" className="mt-4">{post.category}</Badge>
      <h1 className="mt-3 text-[30px] sm:text-[38px] leading-[1.12] font-extrabold">{post.title}</h1>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5"><User size={13} /> {post.author}</span>
        <span>{date(post.published_at)}</span>
        <span className="inline-flex items-center gap-1.5"><Clock size={13} /> {post.read_minutes} min read</span>
      </div>
      <img src={post.image} alt="" className="mt-6 rounded-2xl w-full h-64 object-cover" loading="lazy" />
      <div className="prose-vch mt-7 text-[15px] text-ink/85">
        {post.body.split('\n\n').map((p) => <p key={p.slice(0, 30)}>{p}</p>)}
      </div>
      <div className="mt-8 rounded-xl bg-soft p-4 text-[12px] text-muted leading-relaxed">
        This article gives general educational information. It does not describe a specific policy and does not guarantee coverage, approval or payment. Ask our team or the issuing insurer about your own situation.
      </div>
      <div className="mt-8 flex flex-wrap gap-3 border-t border-line pt-6">
        <LinkButton to="/get-a-quote">Request information</LinkButton>
        <LinkButton to="/plans" variant="outline">Compare plans</LinkButton>
      </div>
      {related?.length > 0 && (
        <div className="mt-12">
          <h2 className="text-[18px] font-extrabold">Related reading</h2>
          <div className="mt-4 grid sm:grid-cols-3 gap-4">
            {related.map((r) => (
              <Link key={r.slug} to={`/resources/${r.slug}`} className="card card-hover p-4">
                <Badge tone="green">{r.category}</Badge>
                <p className="text-[13px] font-bold mt-2 leading-snug">{r.title}</p>
                <p className="text-[11px] text-muted mt-1.5">{date(r.published_at)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
