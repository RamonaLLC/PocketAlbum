import React, { useState, useEffect } from 'react';
import { NewsArticle, User } from '../../types.ts';
import { fetchNewsArticles, reactToNewsArticle } from '../../utils/api.ts';
import { ArticleDetailModal } from './ArticleDetailModal.tsx';
import { NewsSourceManagerModal } from './NewsSourceManagerModal.tsx';
import { ManualArticleModal } from './ManualArticleModal.tsx';
import { Search, ThumbsUp, ThumbsDown, Radio, Plus, ArrowRight, X } from 'lucide-react';

// Decode feed typography as text only. No article HTML is rendered.
function plainText(text: string) {
  const replacements: Record<string, string> = { amp: '&', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—' };
  return text.replace(/&(#(?:x[\da-f]+|\d+)|[a-z]+);/gi, (raw, code: string) => {
    if (!code.startsWith('#')) return replacements[code] ?? raw;
    const value = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return value <= 0x10ffff ? String.fromCodePoint(value) : raw;
  });
}

function StoryImage({ article }: { article: NewsArticle }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="story-image" aria-hidden="true">
      {article.image_url && !failed
        ? <img src={article.image_url} onError={() => setFailed(true)} alt="" referrerPolicy="no-referrer" />
        : <div className="reference-photo morgan" style={{ backgroundImage: 'url(/specimens/morgan.jpg)' }} />}
    </div>
  );
}

interface NewsCenterProps {
  currentUser: User | null;
  onNavigateToSeries?: (seriesId: string) => void;
}

const CATEGORIES = [
  'All',
  'U.S. Coins',
  'World',
  'Errors',
  'Varieties',
  'VAM',
  'Auctions',
  'Grading',
  'U.S. Mint',
  'Research',
  'Paper Money',
  'Market',
] as const;

export function NewsCenter({ currentUser, onNavigateToSeries }: NewsCenterProps) {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'popular' | 'breaking'>('latest');

  // Modals
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [isSourceManagerOpen, setIsSourceManagerOpen] = useState(false);
  const [isManualImportOpen, setIsManualImportOpen] = useState(false);

  // Reaction lock
  const [reactingArticleId, setReactingArticleId] = useState<string | null>(null);

  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    // Pick up server imports while the news page remains open.
    const refreshVisibleNews = () => {
      if (document.visibilityState === 'visible') setRefresh(value => value + 1);
    };
    const interval = window.setInterval(refreshVisibleNews, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', refreshVisibleNews);
    window.addEventListener('focus', refreshVisibleNews);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshVisibleNews);
      window.removeEventListener('focus', refreshVisibleNews);
    };
  }, []);
  useEffect(() => {
    let active = true;
    setIsLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const data = await fetchNewsArticles({
          category: selectedCategory,
          q: searchQuery.trim(),
          sort: sortBy,
          current_user_id: currentUser?.id,
        });
        if (active) {
          setFailed(false);
          setArticles(data.map(article => ({
            ...article,
            title: plainText(article.title),
            summary: plainText(article.summary ?? ''),
          })));
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setIsLoading(false);
      }
    }, searchQuery ? 240 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [selectedCategory, sortBy, searchQuery, currentUser?.id, refresh]);

  const handleReaction = async (article: NewsArticle, reactionType: 'like' | 'dislike', e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!currentUser || reactingArticleId === article.id) return;
    setReactingArticleId(article.id);
    try {
      const res = await reactToNewsArticle(article.id, currentUser.id, reactionType);
      setArticles((prev) =>
        prev.map((a) =>
          a.id === article.id
            ? {
                ...a,
                likes_count: res.likes_count,
                dislikes_count: res.dislikes_count,
                user_reaction: res.user_reaction,
              }
            : a
        )
      );
      if (selectedArticle && selectedArticle.id === article.id) {
        setSelectedArticle({
          ...selectedArticle,
          likes_count: res.likes_count,
          dislikes_count: res.dislikes_count,
          user_reaction: res.user_reaction,
        });
      }
    } catch (err) {
      console.error('Failed to react:', err);
    } finally {
      setReactingArticleId(null);
    }
  };

  const feature = selectedCategory === 'All' && !searchQuery && sortBy === 'latest'
    ? articles[0]
    : undefined;
  const stories = feature ? [feature, ...articles.filter(article => article.id !== feature.id)] : articles;

  return (
    <div className="news-page">
      <div className="news-heading">
        <h1>Collector <em>news</em></h1>
        {Boolean(currentUser?.is_admin) && (
          <div className="flex gap-2">
            <button onClick={() => setIsSourceManagerOpen(true)} aria-label="News sources" title="News sources">
              <Radio size={17} /><span>Sources</span>
            </button>
            <button onClick={() => setIsManualImportOpen(true)} aria-label="Import story" title="Import story">
              <Plus size={17} /><span>Import story</span>
            </button>
          </div>
        )}
      </div>
      <div className="news-tools">
        <div className="flex items-center gap-2 px-3">
          <Search size={17} className="text-pine shrink-0" />
          <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            className="w-full min-w-0 h-full text-sm" aria-label="Search news" placeholder="Search stories" />
          {searchQuery && <button aria-label="Clear search" onClick={() => setSearchQuery('')}><X size={18} /></button>}
        </div>
        <select aria-label="Sort news" value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}>
          <option value="latest">Latest</option>
          <option value="popular">Popular</option>
          <option value="breaking">Breaking</option>
        </select>
      </div>
      <div className="news-categories" role="group" aria-label="Topics">
        {CATEGORIES.map(cat => (
          <button key={cat} onClick={() => setSelectedCategory(cat)} aria-pressed={cat === selectedCategory}>{cat}</button>
        ))}
      </div>
      {isLoading ? <p role="status" className="album-message">Loading stories…</p>
        : failed ? <p role="alert" className="album-message">Unable to load news. <button onClick={() => setRefresh(r => r + 1)}>Retry</button></p>
        : !stories.length ? <p className="album-message">No stories found.<button onClick={() => {
          setSearchQuery(''); setSelectedCategory('All'); setSortBy('latest');
        }}>Show all news</button></p>
        : stories.map(article => {
          const lead = article.id === feature?.id;
          return (
            <article key={article.id} className={lead ? 'story lead-story' : 'story'}>
              <button className="story-link" onClick={() => setSelectedArticle(article)}>
                {(lead || article.image_url) && <StoryImage article={article} />}
                <div className="story-body">
                  <div className="story-kicker">
                    {article.is_breaking ? <strong>Breaking · </strong> : lead ? 'Featured · ' : ''}{article.category}
                  </div>
                  <h2>{article.title}</h2>
                  <div className="story-byline">{article.source_name} · {new Date(article.publication_date).toLocaleDateString('en-US', {
                    month: 'short', day: 'numeric', year: 'numeric',
                  })}</div>
                  {article.summary && <p>{article.summary}</p>}
                </div>
              </button>
              <div className="story-actions">
                <button onClick={() => setSelectedArticle(article)}>Read story <ArrowRight size={15} /></button>
                {article.related_series_details?.map(series => (
                  <button key={series.id} onClick={() => onNavigateToSeries?.(series.id)}>{series.name}</button>
                ))}
                <div className="flex gap-1 ml-auto">
                  {(['like', 'dislike'] as const).map(kind => {
                    const Icon = kind === 'like' ? ThumbsUp : ThumbsDown;
                    return <button key={kind} onClick={() => handleReaction(article, kind)}
                      aria-label={kind === 'like' ? 'Like story' : 'Dislike story'} aria-pressed={article.user_reaction === kind}
                      disabled={!currentUser || reactingArticleId === article.id}>
                      <Icon size={15} />{(kind === 'like' ? article.likes_count : article.dislikes_count) || 0}
                    </button>;
                  })}
                </div>
              </div>
            </article>
          );
        })}

      {/* Article Detail Reading Modal */}
      {selectedArticle && (
        <ArticleDetailModal
          article={selectedArticle}
          isOpen={!!selectedArticle}
          onClose={() => setSelectedArticle(null)}
          currentUser={currentUser}
          onArticleUpdated={(updated) => {
            setSelectedArticle(updated);
            setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
          }}
          onViewCoinSeries={(seriesId) => {
            setSelectedArticle(null);
            onNavigateToSeries?.(seriesId);
          }}
        />
      )}

      {/* Admin News Source Manager Modal */}
      {isSourceManagerOpen && (
        <NewsSourceManagerModal
          isOpen={isSourceManagerOpen}
          onClose={() => setIsSourceManagerOpen(false)}
          onSourcesUpdated={() => setRefresh(r => r + 1)}
        />
      )}

      {/* Admin Manual Article Import Modal */}
      {isManualImportOpen && (
        <ManualArticleModal
          isOpen={isManualImportOpen}
          onClose={() => setIsManualImportOpen(false)}
          onArticleCreated={(newArt) => {
            setArticles((prev) => [newArt, ...prev]);
            setSelectedArticle(newArt);
          }}
        />
      )}
    </div>
  );
}
