import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertCircle,
  ArrowDownToLine,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  CloudUpload,
  Compass,
  Download,
  FileArchive,
  FileImage,
  Gamepad2,
  Heart,
  Home,
  LogIn,
  LogOut,
  Menu,
  MoreHorizontal,
  PackageOpen,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Sun,
  Trash2,
  Upload,
  User,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { supabase } from './supabase';

type NavKey = 'home' | 'explore' | 'publish' | 'downloads' | 'profile' | 'admin';
type AuthMode = 'login' | 'signup';
type Theme = 'dark' | 'light';
type AppStatus = 'pending' | 'approved' | 'rejected';

type AppRecord = {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  version: string;
  category: string;
  developer_name: string;
  icon_url: string;
  screenshots: string[];
  apk_storage_path: string;
  file_size: number;
  status: AppStatus;
  rejection_reason: string | null;
  is_featured: boolean;
  downloads: number;
  rating: number;
  review_count: number;
  created_at: string;
  updated_at: string;
};

type Profile = {
  id: string;
  username: string;
  avatar_url: string | null;
  role: 'user' | 'admin';
  created_at: string;
};

type Review = {
  id: string;
  app_id: string;
  user_id: string;
  rating: number;
  comment: string;
  created_at: string;
};

type DownloadRecord = {
  id: string;
  app_id: string;
  downloaded_at: string;
  apps: AppRecord | null;
};

type PublishForm = {
  name: string;
  description: string;
  version: string;
  category: string;
  developerName: string;
  icon: File | null;
  screenshots: File[];
  apk: File | null;
};

const categories = ['Games', 'Tools', 'Productivity', 'Education', 'Entertainment', 'Social', 'Utilities', 'Personalization', 'Other'];
const logoPath = '/file_00000000b0bc82079f7e0ba165c3e0ab.png';
const maxApkBytes = 524288000;

const initialPublishForm: PublishForm = {
  name: '',
  description: '',
  version: '1.0.0',
  category: 'Tools',
  developerName: '',
  icon: null,
  screenshots: [],
  apk: null,
};

function formatDownloads(value: number): string {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return `${value}`;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1073741824) return `${(bytes / 1073741824).toFixed(1)} GB`;
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
}

function getInitials(value: string): string {
  return value.split(' ').map((part: string) => part[0]).join('').slice(0, 2).toUpperCase();
}

function StarRating({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span className="star-rating" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star: number) => (
        <Star key={star} size={size} fill={star <= Math.round(rating) ? 'currentColor' : 'none'} />
      ))}
    </span>
  );
}

function AppIcon({ app, size = 'md' }: { app: Pick<AppRecord, 'icon_url' | 'name' | 'category'>; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className={`app-icon app-icon-${size}`}>
      {app.icon_url ? <img src={app.icon_url} alt={`${app.name} icon`} /> : <PackageOpen size={size === 'lg' ? 34 : 24} />}
    </div>
  );
}

function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><PackageOpen size={26} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

function AppCard({ app, onOpen, onDownload, onWishlist, isWishlisted }: { app: AppRecord; onOpen: (app: AppRecord) => void; onDownload: (app: AppRecord) => void; onWishlist?: (app: AppRecord) => void; isWishlisted?: boolean }) {
  return (
    <article className="app-card">
      <button className="app-card-main" onClick={() => onOpen(app)} aria-label={`View ${app.name}`}>
        <AppIcon app={app} />
        <div className="app-card-copy">
          <h3>{app.name}</h3>
          <p>{app.developer_name}</p>
          <span className="category-label">{app.category}</span>
        </div>
        {onWishlist && (
          <button className={`wishlist-button ${isWishlisted ? 'active' : ''}`} onClick={(event: React.MouseEvent<HTMLButtonElement>) => { event.stopPropagation(); onWishlist(app); }} aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}>
            <Heart size={16} fill={isWishlisted ? 'currentColor' : 'none'} />
          </button>
        )}
      </button>
      <div className="app-card-meta">
        <span><StarRating rating={app.rating} size={12} /> <strong>{app.rating.toFixed(1)}</strong></span>
        <span>{formatDownloads(app.downloads)} downloads</span>
      </div>
      <div className="app-card-actions">
        <button className="button button-primary button-small" onClick={() => onDownload(app)}><Download size={14} /> Get</button>
        <button className="button button-ghost button-small" onClick={() => onOpen(app)}>Details <ChevronRight size={14} /></button>
      </div>
    </article>
  );
}

function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('xyco-theme') as Theme) || 'dark');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeNav, setActiveNav] = useState<NavKey>('home');
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [ownedApps, setOwnedApps] = useState<AppRecord[]>([]);
  const [pendingApps, setPendingApps] = useState<AppRecord[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [sort, setSort] = useState('newest');
  const [selectedApp, setSelectedApp] = useState<AppRecord | null>(null);
  const [downloadApp, setDownloadApp] = useState<AppRecord | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [publishForm, setPublishForm] = useState<PublishForm>(initialPublishForm);
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishMessage, setPublishMessage] = useState('');
  const [publishError, setPublishError] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewMessage, setReviewMessage] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('xyco-theme', theme);
  }, [theme]);

  useEffect(() => {
    let mounted = true;
    const loadSession = async (): Promise<void> => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(data.session);
      setAuthLoading(false);
    };
    void loadSession();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void (async () => {
        if (!mounted) return;
        setSession(nextSession);
        setAuthLoading(false);
      })();
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    void loadApps();
  }, []);

  useEffect(() => {
    if (session?.user.id) {
      void loadPrivateData(session.user.id);
    } else {
      setProfile(null);
      setOwnedApps([]);
      setPendingApps([]);
      setWishlistIds([]);
      setDownloads([]);
    }
  }, [session?.user.id]);

  useEffect(() => {
    if (!selectedApp) {
      setReviews([]);
      return;
    }
    void loadReviews(selectedApp.id);
  }, [selectedApp]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const filteredApps = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...apps]
      .filter((app: AppRecord) => activeCategory === 'All' || app.category === activeCategory)
      .filter((app: AppRecord) => !query || `${app.name} ${app.developer_name} ${app.category}`.toLowerCase().includes(query))
      .sort((a: AppRecord, b: AppRecord) => {
        if (sort === 'downloads') return b.downloads - a.downloads;
        if (sort === 'rating') return b.rating - a.rating;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [activeCategory, apps, search, sort]);

  const featuredApps = apps.filter((app: AppRecord) => app.is_featured).slice(0, 4);
  const trendingApps = [...apps].sort((a: AppRecord, b: AppRecord) => b.downloads - a.downloads).slice(0, 4);
  const newApps = [...apps].sort((a: AppRecord, b: AppRecord) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 4);

  async function loadApps(): Promise<void> {
    const { data, error } = await supabase.from('apps').select('*').eq('status', 'approved').order('created_at', { ascending: false });
    if (!error && data) setApps(data as AppRecord[]);
  }

  async function loadPrivateData(userId: string): Promise<void> {
    const [profileResult, ownedResult, wishlistResult, downloadResult] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('apps').select('*').eq('owner_id', userId).order('created_at', { ascending: false }),
      supabase.from('wishlists').select('app_id').eq('user_id', userId),
      supabase.from('downloads').select('id, app_id, downloaded_at, apps(*)').eq('user_id', userId).order('downloaded_at', { ascending: false }),
    ]);
    if (profileResult.data) {
      setProfile(profileResult.data as Profile);
      setProfileName(profileResult.data.username);
    }
    if (ownedResult.data) {
      const own = ownedResult.data as AppRecord[];
      setOwnedApps(own);
      setPendingApps(own.filter((app: AppRecord) => app.status === 'pending'));
    }
    if (wishlistResult.data) setWishlistIds(wishlistResult.data.map((row: { app_id: string }) => row.app_id));
    if (downloadResult.data) {
      const history = downloadResult.data.map((record: { id: string; app_id: string; downloaded_at: string; apps: AppRecord | AppRecord[] | null }) => ({
        ...record,
        apps: Array.isArray(record.apps) ? record.apps[0] ?? null : record.apps,
      }));
      setDownloads(history as DownloadRecord[]);
    }
    if (profileResult.data?.role === 'admin') {
      const { data } = await supabase.from('apps').select('*').eq('status', 'pending').order('created_at', { ascending: true });
      if (data) setPendingApps(data as AppRecord[]);
    }
  }

  async function loadReviews(appId: string): Promise<void> {
    const { data } = await supabase.from('reviews').select('*').eq('app_id', appId).order('created_at', { ascending: false });
    if (data) setReviews(data as Review[]);
  }

  function requireAuth(nextNav: NavKey = activeNav): boolean {
    if (session) return true;
    setAuthOpen(true);
    setAuthMode('login');
    setActiveNav(nextNav);
    return false;
  }

  function navigate(nextNav: NavKey): void {
    if ((nextNav === 'publish' || nextNav === 'downloads' || nextNav === 'profile') && !requireAuth(nextNav)) return;
    if (nextNav === 'admin' && profile?.role !== 'admin') return;
    setSelectedApp(null);
    setActiveNav(nextNav);
  }

  async function handleAuth(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const result = authMode === 'login'
        ? await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword })
        : await supabase.auth.signUp({ email: authEmail, password: authPassword, options: { data: { username: authUsername.trim() } } });
      if (result.error) {
        const message = result.error.message.toLowerCase();
        if (message.includes('already registered') || message.includes('already exists')) {
          setAuthError('That email is already registered. Switch to Sign in instead.');
        } else if (message.includes('signup') && (message.includes('disabled') || message.includes('not allowed'))) {
          setAuthError('New account creation is currently disabled for this store.');
        } else if (message.includes('email not confirmed')) {
          setAuthError('Check your email for the confirmation link before signing in.');
        } else if (message.includes('password')) {
          setAuthError('Use a password with at least 6 characters.');
        } else if (message.includes('invalid login credentials')) {
          setAuthError('That email or password is not correct.');
        } else {
          setAuthError(authMode === 'signup' ? 'We could not create that account. Try another email and try again.' : 'We could not sign you in. Check your details and try again.');
        }
        return;
      }
      const needsConfirmation = authMode === 'signup' && !result.data.session;
      setAuthOpen(false);
      setAuthEmail('');
      setAuthPassword('');
      setAuthUsername('');
      setToast(needsConfirmation ? 'Account created. Check your email to finish signing in.' : authMode === 'login' ? 'Welcome back to XYCO STORE.' : 'Your XYCO STORE account is ready.');
    } catch (error) {
      console.error('authentication failed', error);
      setAuthError('The account service is temporarily unavailable. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut(): Promise<void> {
    await supabase.auth.signOut();
    setActiveNav('home');
    setToast('You have been signed out.');
  }

  async function handlePasswordReset(): Promise<void> {
    if (!authEmail) {
      setAuthError('Enter your email first, then choose reset password.');
      return;
    }
    await supabase.auth.resetPasswordForEmail(authEmail);
    setAuthError('If that email is registered, a reset link is on its way.');
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!session || !profileName.trim()) return;
    const { error } = await supabase.from('profiles').update({ username: profileName.trim() }).eq('id', session.user.id);
    if (error) {
      setProfileMessage('Could not save your profile right now.');
      return;
    }
    setProfile((current: Profile | null) => current ? { ...current, username: profileName.trim() } : current);
    setProfileMessage('Profile saved.');
    setToast('Profile updated.');
  }

  function updatePublishField(field: keyof PublishForm, value: string | File | File[] | null): void {
    setPublishForm((current: PublishForm) => ({ ...current, [field]: value }));
  }

  function handleImageChange(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.target.files ?? []).filter((file: File) => file.type.startsWith('image/'));
    updatePublishField('screenshots', files.slice(0, 5));
  }

  function handleApkChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0] ?? null;
    setPublishError('');
    if (file && (!file.name.toLowerCase().endsWith('.apk') || file.size > maxApkBytes)) {
      setPublishError('Choose an APK file under 500 MB.');
      updatePublishField('apk', null);
      return;
    }
    updatePublishField('apk', file);
  }

  async function uploadFile(bucket: string, path: string, file: File): Promise<string> {
    const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (error) throw error;
    if (bucket === 'app-media') return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    return path;
  }

  async function publishApp(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!session || !publishForm.icon || !publishForm.apk) {
      setPublishError('Add an app icon and APK before submitting.');
      return;
    }
    setPublishBusy(true);
    setPublishError('');
    setPublishMessage('');
    const appId = crypto.randomUUID();
    try {
      const basePath = `${session.user.id}/${appId}`;
      const iconUrl = await uploadFile('app-media', `${basePath}/icon-${publishForm.icon.name}`, publishForm.icon);
      const screenshotUrls: string[] = [];
      for (const [index, screenshot] of publishForm.screenshots.entries()) {
        screenshotUrls.push(await uploadFile('app-media', `${basePath}/screenshot-${index}-${screenshot.name}`, screenshot));
      }
      const apkPath = await uploadFile('apks', `${basePath}/release.apk`, publishForm.apk);
      const { error } = await supabase.from('apps').insert({
        id: appId,
        name: publishForm.name.trim(),
        description: publishForm.description.trim(),
        version: publishForm.version.trim(),
        category: publishForm.category,
        developer_name: publishForm.developerName.trim(),
        icon_url: iconUrl,
        screenshots: screenshotUrls,
        apk_storage_path: apkPath,
        file_size: publishForm.apk.size,
      });
      if (error) throw error;
      setPublishForm(initialPublishForm);
      setPublishMessage('Submitted for review. You will see the approval status in your dashboard.');
      await loadPrivateData(session.user.id);
      setActiveNav('profile');
    } catch (error) {
      console.error('publish failed', error);
      setPublishError('We could not publish this app. Check the files and try again.');
    } finally {
      setPublishBusy(false);
    }
  }

  async function toggleWishlist(app: AppRecord): Promise<void> {
    if (!requireAuth()) return;
    const saved = wishlistIds.includes(app.id);
    if (saved) {
      const { error } = await supabase.from('wishlists').delete().eq('app_id', app.id).eq('user_id', session?.user.id);
      if (!error) setWishlistIds((current: string[]) => current.filter((id: string) => id !== app.id));
    } else {
      const { error } = await supabase.from('wishlists').insert({ app_id: app.id });
      if (!error) setWishlistIds((current: string[]) => [...current, app.id]);
    }
  }

  async function startDownload(): Promise<void> {
    if (!downloadApp) return;
    const app = downloadApp;
    setDownloadApp(null);
    setToast('Preparing your secure download…');
    const { data, error } = await supabase.functions.invoke('download-apk', { body: { appId: app.id } });
    if (error || !data?.url) {
      setToast('This APK is temporarily unavailable.');
      return;
    }
    const link = document.createElement('a');
    link.href = data.url as string;
    link.download = `${app.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${app.version}.apk`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setToast(`${app.name} download started.`);
    await loadApps();
    if (session) await loadPrivateData(session.user.id);
  }

  async function submitReview(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedApp || !requireAuth()) return;
    setReviewMessage('');
    const { error } = await supabase.from('reviews').upsert({ app_id: selectedApp.id, rating: reviewRating, comment: reviewText.trim() }, { onConflict: 'app_id,user_id' });
    if (error) {
      setReviewMessage('Could not save your review. Add a little more detail and try again.');
      return;
    }
    setReviewText('');
    setReviewMessage('Review saved.');
    await Promise.all([loadReviews(selectedApp.id), loadApps()]);
    const updated = apps.find((app: AppRecord) => app.id === selectedApp.id);
    if (updated) setSelectedApp({ ...updated, rating: reviewRating });
  }

  async function reviewApp(appId: string, status: 'approved' | 'rejected'): Promise<void> {
    const { error } = await supabase.rpc('review_app', { p_app_id: appId, p_status: status, p_reason: status === 'rejected' ? 'Please review the submission guidelines and resubmit.' : null });
    if (error) {
      setToast('Only an authorized admin can review submissions.');
      return;
    }
    setToast(status === 'approved' ? 'App approved and now visible in the store.' : 'App rejected and returned to the owner.');
    if (session) await loadPrivateData(session.user.id);
    await loadApps();
  }

  async function deleteOwnedApp(appId: string): Promise<void> {
    const { error } = await supabase.from('apps').delete().eq('id', appId);
    if (error) {
      setToast('Could not remove this app right now.');
      return;
    }
    setOwnedApps((current: AppRecord[]) => current.filter((app: AppRecord) => app.id !== appId));
    setToast('App removed from your dashboard.');
  }

  function renderHome(): React.ReactNode {
    return (
      <>
        <section className="hero-card">
          <div className="hero-content">
            <span className="eyebrow"><Sparkles size={14} /> The open Android marketplace</span>
            <h1>Discover apps<br /><em>worth keeping.</em></h1>
            <p>Find focused tools, playful games, and fresh ideas from independent developers around the world.</p>
            <div className="hero-actions"><button className="button button-white" onClick={() => navigate('explore')}>Explore the store <ArrowDownToLine size={16} /></button><button className="button button-hero-ghost" onClick={() => navigate('publish')}><Plus size={16} /> Publish an app</button></div>
          </div>
          <div className="hero-orbit"><div className="orbit-ring orbit-ring-one" /><div className="orbit-ring orbit-ring-two" /><div className="hero-logo"><img src={logoPath} alt="XYCO STORE" /></div><span className="orbit-dot orbit-dot-one" /><span className="orbit-dot orbit-dot-two" /></div>
        </section>
        <section className="section-block category-block"><div className="section-heading"><div><span className="section-kicker">Browse by mood</span><h2>Find your next favorite</h2></div><button className="text-button" onClick={() => navigate('explore')}>View all <ChevronRight size={16} /></button></div><div className="category-grid">{categories.map((category: string, index: number) => <button key={category} className="category-tile" onClick={() => { setActiveCategory(category); navigate('explore'); }}><span className={`category-symbol category-${index}`}><CategoryIcon category={category} /></span><span>{category}</span><ChevronRight size={15} /></button>)}</div></section>
        <AppSection title="Featured on XYCO" kicker="Editor picks" apps={featuredApps} emptyTitle="Featured apps are coming soon" emptyDescription="Once creators publish their best work, editor picks will appear here." onOpen={setSelectedApp} onDownload={setDownloadApp} onWishlist={toggleWishlist} wishlistIds={wishlistIds} />
        <AppSection title="Trending now" kicker="Popular this week" apps={trendingApps} emptyTitle="Your next download starts here" emptyDescription="Explore the store to see apps as soon as they are approved." onOpen={setSelectedApp} onDownload={setDownloadApp} onWishlist={toggleWishlist} wishlistIds={wishlistIds} />
        <AppSection title="Fresh releases" kicker="Just published" apps={newApps} emptyTitle="A quiet moment before launch" emptyDescription="Newly approved apps will show up in this space." onOpen={setSelectedApp} onDownload={setDownloadApp} onWishlist={toggleWishlist} wishlistIds={wishlistIds} />
      </>
    );
  }

  function renderExplore(): React.ReactNode {
    return <section className="page-section"><div className="page-title-row"><div><span className="section-kicker">The full catalog</span><h1>Explore apps</h1><p>Search the latest approved releases from the XYCO community.</p></div><div className="explore-count"><strong>{filteredApps.length}</strong><span>available apps</span></div></div><div className="filters-row"><div className="filter-search"><Search size={17} /><input value={search} onChange={(event: ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)} placeholder="Search apps, developers, categories" /><SlidersHorizontal size={16} /></div><select value={sort} onChange={(event: ChangeEvent<HTMLSelectElement>) => setSort(event.target.value)} aria-label="Sort apps"><option value="newest">Newest first</option><option value="downloads">Most downloaded</option><option value="rating">Highest rated</option></select></div><div className="chip-row"><button className={`category-chip ${activeCategory === 'All' ? 'active' : ''}`} onClick={() => setActiveCategory('All')}>All apps</button>{categories.map((category: string) => <button key={category} className={`category-chip ${activeCategory === category ? 'active' : ''}`} onClick={() => setActiveCategory(category)}>{category}</button>)}</div>{filteredApps.length ? <div className="app-grid">{filteredApps.map((app: AppRecord) => <AppCard key={app.id} app={app} onOpen={setSelectedApp} onDownload={setDownloadApp} onWishlist={toggleWishlist} isWishlisted={wishlistIds.includes(app.id)} />)}</div> : <EmptyState title="No apps match that search" description="Try another keyword or clear the category filter to keep exploring." action={<button className="button button-secondary" onClick={() => { setSearch(''); setActiveCategory('All'); }}>Clear filters</button>} />}</section>;
  }

  function renderPublish(): React.ReactNode {
    return <section className="page-section narrow-page"><div className="page-title-row"><div><span className="section-kicker">For creators</span><h1>Publish your app</h1><p>Share something useful with the XYCO community. Every app is reviewed before it goes live.</p></div><div className="publish-trust"><ShieldCheck size={18} /><span>Moderated<br />marketplace</span></div></div><form className="publish-layout" onSubmit={publishApp}><div className="publish-form-card"><div className="form-card-heading"><span className="step-number">01</span><div><h2>App details</h2><p>Tell people what makes your app worth installing.</p></div></div><div className="form-grid"><label>App name<input required minLength={2} maxLength={80} value={publishForm.name} onChange={(event: ChangeEvent<HTMLInputElement>) => updatePublishField('name', event.target.value)} placeholder="e.g. Focus Flow" /></label><label>Developer name<input required minLength={2} maxLength={80} value={publishForm.developerName} onChange={(event: ChangeEvent<HTMLInputElement>) => updatePublishField('developerName', event.target.value)} placeholder="Your studio or name" /></label><label>Version<input required value={publishForm.version} onChange={(event: ChangeEvent<HTMLInputElement>) => updatePublishField('version', event.target.value)} placeholder="1.0.0" /></label><label>Category<select value={publishForm.category} onChange={(event: ChangeEvent<HTMLSelectElement>) => updatePublishField('category', event.target.value)}>{categories.map((category: string) => <option key={category}>{category}</option>)}</select></label><label className="full-span">Description<textarea required minLength={20} maxLength={5000} rows={6} value={publishForm.description} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => updatePublishField('description', event.target.value)} placeholder="Describe the experience, key features, and who it is for." /></label></div></div><div className="publish-form-card"><div className="form-card-heading"><span className="step-number">02</span><div><h2>Store assets</h2><p>A clear icon and screenshots help people decide faster.</p></div></div><div className="upload-grid"><FileUpload label="App icon" hint="PNG, JPG, or WEBP" file={publishForm.icon} accept="image/png,image/jpeg,image/webp" onChange={(event: ChangeEvent<HTMLInputElement>) => updatePublishField('icon', event.target.files?.[0] ?? null)} required /><FileUpload label="Screenshots" hint="Up to 5 images" file={publishForm.screenshots.length ? publishForm.screenshots : null} accept="image/png,image/jpeg,image/webp" onChange={handleImageChange} multiple /></div></div><div className="publish-form-card"><div className="form-card-heading"><span className="step-number">03</span><div><h2>APK release</h2><p>Upload the actual Android package. Maximum file size is 500 MB.</p></div></div><label className="apk-dropzone"><input type="file" accept=".apk,application/vnd.android.package-archive" onChange={handleApkChange} required /><span className="upload-circle"><FileArchive size={24} /></span><strong>{publishForm.apk ? publishForm.apk.name : 'Choose your APK file'}</strong><span>{publishForm.apk ? formatFileSize(publishForm.apk.size) : 'APK files only, up to 500 MB'}</span><span className="button button-secondary button-small"><Upload size={14} /> Browse files</span></label>{publishError && <p className="form-message error"><AlertCircle size={15} /> {publishError}</p>}{publishMessage && <p className="form-message success"><Check size={15} /> {publishMessage}</p>}<div className="publish-submit-row"><p><ShieldCheck size={16} /> Your APK stays private until an admin approves the listing.</p><button className="button button-primary" type="submit" disabled={publishBusy}>{publishBusy ? <><span className="button-spinner" /> Uploading…</> : <><CloudUpload size={16} /> Submit for review</>}</button></div></div></form></section>;
  }

  function renderDownloads(): React.ReactNode {
    return <section className="page-section"><div className="page-title-row"><div><span className="section-kicker">Your library</span><h1>Download history</h1><p>Apps you have downloaded from XYCO STORE.</p></div><div className="history-badge"><ArrowDownToLine size={18} /><strong>{downloads.length}</strong><span>downloads</span></div></div>{downloads.length ? <div className="history-list">{downloads.map((record: DownloadRecord) => record.apps ? <button className="history-item" key={record.id} onClick={() => setSelectedApp(record.apps)}><AppIcon app={record.apps} size="sm" /><div><strong>{record.apps.name}</strong><span>{record.apps.developer_name}</span></div><time>{formatDate(record.downloaded_at)}</time><ChevronRight size={16} /></button> : null)}</div> : <EmptyState title="Your library is waiting" description="Download an approved app and it will appear here for quick access." action={<button className="button button-primary" onClick={() => navigate('explore')}>Explore apps <Compass size={16} /></button>} />}</section>;
  }

  function renderProfile(): React.ReactNode {
    const wishlistApps = apps.filter((app: AppRecord) => wishlistIds.includes(app.id));
    return <section className="page-section"><div className="profile-hero"><div className="profile-avatar">{profile ? getInitials(profile.username) : <User size={24} />}</div><div><span className="section-kicker">Your account</span><h1>{profile?.username || 'Your profile'}</h1><p>{session?.user.email}</p></div><button className="button button-secondary profile-edit-button" onClick={() => setProfileOpen(true)}><Pencil size={15} /> Edit profile</button></div><div className="profile-stats"><div><strong>{ownedApps.length}</strong><span>Published apps</span></div><div><strong>{downloads.length}</strong><span>Downloads</span></div><div><strong>{wishlistApps.length}</strong><span>Saved apps</span></div><div><strong>{ownedApps.filter((app: AppRecord) => app.status === 'approved').length}</strong><span>Live apps</span></div></div><div className="dashboard-section"><div className="section-heading"><div><span className="section-kicker">Creator dashboard</span><h2>Your published apps</h2></div><button className="button button-primary button-small" onClick={() => navigate('publish')}><Plus size={14} /> Publish app</button></div>{ownedApps.length ? <div className="owned-list">{ownedApps.map((app: AppRecord) => <div className="owned-item" key={app.id}><AppIcon app={app} size="sm" /><div className="owned-copy"><strong>{app.name}</strong><span>{app.category} · v{app.version}</span></div><StatusBadge status={app.status} /><span className="owned-downloads"><Download size={14} /> {formatDownloads(app.downloads)}</span><button className="icon-button" onClick={() => deleteOwnedApp(app.id)} aria-label={`Delete ${app.name}`}><Trash2 size={16} /></button></div>)}</div> : <EmptyState title="No published apps yet" description="Your creator dashboard will show review status and download stats here." action={<button className="button button-primary" onClick={() => navigate('publish')}><Plus size={16} /> Publish your first app</button>} />}</div><div className="dashboard-section"><div className="section-heading"><div><span className="section-kicker">Saved for later</span><h2>Your wishlist</h2></div></div>{wishlistApps.length ? <div className="app-grid">{wishlistApps.map((app: AppRecord) => <AppCard key={app.id} app={app} onOpen={setSelectedApp} onDownload={setDownloadApp} onWishlist={toggleWishlist} isWishlisted />)}</div> : <p className="muted-note">Tap the heart on any approved app to save it here.</p>}</div>{profile?.role === 'admin' && <div className="admin-callout"><div className="admin-callout-icon"><ShieldCheck size={21} /></div><div><strong>Admin workspace</strong><p>Review creator submissions and keep the marketplace healthy.</p></div><button className="button button-secondary" onClick={() => navigate('admin')}>Open dashboard <ChevronRight size={15} /></button></div>}</section>;
  }

  function renderAdmin(): React.ReactNode {
    const liveCount = apps.length;
    const totalDownloads = apps.reduce((sum: number, app: AppRecord) => sum + app.downloads, 0);
    return <section className="page-section"><div className="page-title-row"><div><span className="section-kicker">Operations</span><h1>Admin dashboard</h1><p>Review submissions before they become visible to everyone.</p></div><div className="admin-pill"><ShieldCheck size={16} /> Authorized admin</div></div><div className="admin-stats"><div><span><Store size={17} /> Live apps</span><strong>{liveCount}</strong></div><div><span><Clock3 size={17} /> In review</span><strong>{pendingApps.length}</strong></div><div><span><Download size={17} /> Total downloads</span><strong>{formatDownloads(totalDownloads)}</strong></div></div><div className="dashboard-section"><div className="section-heading"><div><span className="section-kicker">Moderation queue</span><h2>Submissions to review</h2></div></div>{pendingApps.length ? <div className="review-queue">{pendingApps.map((app: AppRecord) => <div className="review-queue-item" key={app.id}><AppIcon app={app} size="sm" /><div className="review-queue-copy"><strong>{app.name}</strong><span>{app.developer_name} · {app.category} · submitted {formatDate(app.created_at)}</span><p>{app.description}</p></div><StatusBadge status={app.status} /><div className="review-actions"><button className="button button-primary button-small" onClick={() => reviewApp(app.id, 'approved')}><Check size={14} /> Approve</button><button className="button button-danger button-small" onClick={() => reviewApp(app.id, 'rejected')}><X size={14} /> Reject</button></div></div>)}</div> : <EmptyState title="The queue is clear" description="New submissions will appear here for review." />}</div></section>;
  }

  const page = activeNav === 'home' ? renderHome() : activeNav === 'explore' ? renderExplore() : activeNav === 'publish' ? renderPublish() : activeNav === 'downloads' ? renderDownloads() : activeNav === 'profile' ? renderProfile() : renderAdmin();

  if (authLoading) return <div className="loading-screen"><img src={logoPath} alt="XYCO STORE" /><span>Loading your store</span></div>;

  return <div className="app-shell"><aside className="sidebar"><div className="brand-lockup" onClick={() => navigate('home')} role="button" tabIndex={0}><img src={logoPath} alt="XYCO STORE" /><span>XYCO <b>STORE</b></span></div><nav className="side-nav"><NavButton icon={<Home size={18} />} label="Home" active={activeNav === 'home'} onClick={() => navigate('home')} /><NavButton icon={<Compass size={18} />} label="Explore" active={activeNav === 'explore'} onClick={() => navigate('explore')} /><NavButton icon={<Upload size={18} />} label="Publish" active={activeNav === 'publish'} onClick={() => navigate('publish')} /><NavButton icon={<ArrowDownToLine size={18} />} label="Downloads" active={activeNav === 'downloads'} onClick={() => navigate('downloads')} /><NavButton icon={<User size={18} />} label="Profile" active={activeNav === 'profile'} onClick={() => navigate('profile')} />{profile?.role === 'admin' && <NavButton icon={<ShieldCheck size={18} />} label="Admin" active={activeNav === 'admin'} onClick={() => navigate('admin')} />}</nav><div className="sidebar-bottom"><button className="side-help"><CircleHelp size={17} /><span>Safety & guidelines</span></button><button className="theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><span><Sun size={16} /> Appearance</span><span className={`toggle-track ${theme === 'light' ? 'on' : ''}`}><span /></span></button>{session ? <button className="sidebar-user" onClick={() => navigate('profile')}><span className="mini-avatar">{getInitials(profile?.username || session.user.email || 'U')}</span><span><strong>{profile?.username || 'Account'}</strong><small>{profile?.role === 'admin' ? 'Administrator' : 'Member'}</small></span><MoreHorizontal size={16} /></button> : <button className="button button-primary full-button" onClick={() => setAuthOpen(true)}><LogIn size={16} /> Sign in</button>}</div></aside><main className="main-content"><header className="topbar"><button className="mobile-menu" aria-label="Open menu"><Menu size={21} /></button><div className="topbar-search"><Search size={17} /><input value={search} onChange={(event: ChangeEvent<HTMLInputElement>) => { setSearch(event.target.value); if (activeNav !== 'explore') setActiveNav('explore'); }} placeholder="Search the store" /></div><div className="topbar-actions"><button className="icon-button topbar-icon" aria-label="Notifications"><Bell size={18} /><i /></button>{session ? <button className="topbar-profile" onClick={() => navigate('profile')}><span className="mini-avatar">{getInitials(profile?.username || session.user.email || 'U')}</span><span>{profile?.username || 'Account'}</span></button> : <button className="button button-secondary button-small" onClick={() => setAuthOpen(true)}><UserPlus size={15} /> Join XYCO</button>}</div></header><div className="content-wrap">{page}</div></main><nav className="mobile-nav"><NavButton icon={<Home size={18} />} label="Home" active={activeNav === 'home'} onClick={() => navigate('home')} /><NavButton icon={<Compass size={18} />} label="Explore" active={activeNav === 'explore'} onClick={() => navigate('explore')} /><NavButton icon={<Plus size={19} />} label="Publish" active={activeNav === 'publish'} onClick={() => navigate('publish')} /><NavButton icon={<ArrowDownToLine size={18} />} label="Downloads" active={activeNav === 'downloads'} onClick={() => navigate('downloads')} /><NavButton icon={<User size={18} />} label="Profile" active={activeNav === 'profile'} onClick={() => navigate('profile')} /></nav>{selectedApp && <AppDetailModal app={selectedApp} reviews={reviews} isWishlisted={wishlistIds.includes(selectedApp.id)} onClose={() => setSelectedApp(null)} onDownload={() => setDownloadApp(selectedApp)} onWishlist={() => toggleWishlist(selectedApp)} reviewText={reviewText} reviewRating={reviewRating} reviewMessage={reviewMessage} onReviewText={setReviewText} onReviewRating={setReviewRating} onSubmitReview={submitReview} session={session} />}{downloadApp && <DownloadModal app={downloadApp} onClose={() => setDownloadApp(null)} onConfirm={startDownload} />}{authOpen && <AuthModal mode={authMode} email={authEmail} password={authPassword} username={authUsername} error={authError} busy={authBusy} onClose={() => setAuthOpen(false)} onModeChange={(mode: AuthMode) => { setAuthMode(mode); setAuthError(''); }} onEmail={setAuthEmail} onPassword={setAuthPassword} onUsername={setAuthUsername} onSubmit={handleAuth} onReset={handlePasswordReset} />}{profileOpen && profile && <Modal onClose={() => setProfileOpen(false)}><div className="modal-heading"><span className="section-kicker">Account settings</span><h2>Edit profile</h2><p>Keep your public creator identity up to date.</p></div><form className="profile-form" onSubmit={saveProfile}><label>Username<input value={profileName} onChange={(event: ChangeEvent<HTMLInputElement>) => setProfileName(event.target.value)} required minLength={2} /></label>{profileMessage && <p className="form-message success"><Check size={15} /> {profileMessage}</p>}<button className="button button-primary full-button" type="submit">Save changes</button><button className="button button-ghost full-button" type="button" onClick={handleSignOut}><LogOut size={15} /> Sign out</button></form></Modal>}{toast && <div className="toast"><Check size={16} /> {toast}</div>}</div>;
}

function CategoryIcon({ category }: { category: string }) {
  if (category === 'Games') return <Gamepad2 size={17} />;
  if (category === 'Education') return <BookOpen size={17} />;
  if (category === 'Productivity') return <Zap size={17} />;
  if (category === 'Social') return <Users size={17} />;
  if (category === 'Tools') return <SlidersHorizontal size={17} />;
  return <PackageOpen size={17} />;
}

function AppSection({ title, kicker, apps, emptyTitle, emptyDescription, onOpen, onDownload, onWishlist, wishlistIds }: { title: string; kicker: string; apps: AppRecord[]; emptyTitle: string; emptyDescription: string; onOpen: (app: AppRecord) => void; onDownload: (app: AppRecord) => void; onWishlist: (app: AppRecord) => void; wishlistIds: string[] }) {
  return <section className="section-block"><div className="section-heading"><div><span className="section-kicker">{kicker}</span><h2>{title}</h2></div><button className="text-button" onClick={() => onOpen(apps[0])} disabled={!apps.length}>See all <ChevronRight size={16} /></button></div>{apps.length ? <div className="app-grid">{apps.map((app: AppRecord) => <AppCard key={app.id} app={app} onOpen={onOpen} onDownload={onDownload} onWishlist={onWishlist} isWishlisted={wishlistIds.includes(app.id)} />)}</div> : <EmptyState title={emptyTitle} description={emptyDescription} />}</section>;
}

function StatusBadge({ status }: { status: AppStatus }) {
  return <span className={`status-badge status-${status}`}><i /> {status}</span>;
}

function NavButton({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return <button className={`nav-button ${active ? 'active' : ''}`} onClick={onClick}>{icon}<span>{label}</span></button>;
}

function FileUpload({ label, hint, file, accept, onChange, multiple = false, required = false }: { label: string; hint: string; file: File | File[] | null; accept: string; onChange: (event: ChangeEvent<HTMLInputElement>) => void; multiple?: boolean; required?: boolean }) {
  const fileName = Array.isArray(file) ? `${file.length} selected` : file?.name;
  return <label className="file-upload"><input type="file" accept={accept} onChange={onChange} multiple={multiple} required={required} /><span className="upload-circle"><FileImage size={21} /></span><strong>{fileName || label}</strong><span>{fileName ? 'Ready to upload' : hint}</span><span className="button button-secondary button-small"><Upload size={14} /> Choose</span></label>;
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" onMouseDown={(event: React.MouseEvent<HTMLDivElement>) => { if (event.target === event.currentTarget) onClose(); }}><div className="modal-card"><button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>{children}</div></div>;
}

function DownloadModal({ app, onClose, onConfirm }: { app: AppRecord; onClose: () => void; onConfirm: () => void }) {
  return <Modal onClose={onClose}><div className="download-modal"><div className="download-modal-icon"><AppIcon app={app} size="lg" /></div><span className="section-kicker">Ready to download</span><h2>{app.name}</h2><p>You're downloading a third-party Android package from <strong>{app.developer_name}</strong>. Only install apps you trust.</p><div className="download-facts"><span><strong>Version</strong>{app.version}</span><span><strong>File size</strong>{formatFileSize(app.file_size)}</span><span><strong>Updated</strong>{formatDate(app.updated_at)}</span></div><div className="modal-actions"><button className="button button-ghost" onClick={onClose}>Cancel</button><button className="button button-primary" onClick={onConfirm}><Download size={16} /> Start download</button></div><small><ShieldCheck size={13} /> XYCO verifies listings, not the safety of third-party code.</small></div></Modal>;
}

function AppDetailModal({ app, reviews, isWishlisted, onClose, onDownload, onWishlist, reviewText, reviewRating, reviewMessage, onReviewText, onReviewRating, onSubmitReview, session }: { app: AppRecord; reviews: Review[]; isWishlisted: boolean; onClose: () => void; onDownload: () => void; onWishlist: () => void; reviewText: string; reviewRating: number; reviewMessage: string; onReviewText: (value: string) => void; onReviewRating: (value: number) => void; onSubmitReview: (event: FormEvent<HTMLFormElement>) => void; session: Session | null }) {
  return <Modal onClose={onClose}><div className="detail-modal"><div className="detail-header"><AppIcon app={app} size="lg" /><div className="detail-heading"><span className="category-label">{app.category}</span><h2>{app.name}</h2><p>by {app.developer_name}</p><span><StarRating rating={app.rating} /> <strong>{app.rating.toFixed(1)}</strong> <small>({app.review_count} reviews)</small></span></div><button className={`wishlist-button detail-wishlist ${isWishlisted ? 'active' : ''}`} onClick={onWishlist}><Heart size={18} fill={isWishlisted ? 'currentColor' : 'none'} /></button></div><div className="detail-actions"><button className="button button-primary" onClick={onDownload}><Download size={16} /> Download APK</button><span><Download size={14} /> {formatDownloads(app.downloads)} downloads</span><span>v{app.version} · {formatFileSize(app.file_size)}</span></div>{app.screenshots.length > 0 && <div className="screenshot-row">{app.screenshots.map((screenshot: string) => <img key={screenshot} src={screenshot} alt={`${app.name} screenshot`} />)}</div>}<div className="detail-description"><span className="section-kicker">About this app</span><p>{app.description}</p></div><div className="reviews-section"><div className="section-heading"><div><span className="section-kicker">Community feedback</span><h3>Reviews</h3></div><span className="rating-summary"><StarRating rating={app.rating} /> {app.rating.toFixed(1)}</span></div>{session && <form className="review-form" onSubmit={onSubmitReview}><div className="review-stars">{[1, 2, 3, 4, 5].map((star: number) => <button key={star} type="button" onClick={() => onReviewRating(star)} className={star <= reviewRating ? 'active' : ''}><Star size={18} fill="currentColor" /></button>)}</div><textarea value={reviewText} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onReviewText(event.target.value)} placeholder="Share a useful note about your experience" minLength={2} required /><button className="button button-secondary button-small" type="submit">Post review</button></form>}{reviewMessage && <p className="form-message success"><Check size={14} /> {reviewMessage}</p>}{reviews.length ? <div className="review-list">{reviews.slice(0, 4).map((review: Review) => <div className="review-item" key={review.id}><div className="review-avatar">{getInitials(review.user_id.slice(0, 2))}</div><div><span><StarRating rating={review.rating} size={12} /> <time>{formatDate(review.created_at)}</time></span><p>{review.comment}</p></div></div>)}</div> : <p className="muted-note">No reviews yet. Be the first to share your experience.</p>}</div></div></Modal>;
}

function AuthModal({ mode, email, password, username, error, busy, onClose, onModeChange, onEmail, onPassword, onUsername, onSubmit, onReset }: { mode: AuthMode; email: string; password: string; username: string; error: string; busy: boolean; onClose: () => void; onModeChange: (mode: AuthMode) => void; onEmail: (value: string) => void; onPassword: (value: string) => void; onUsername: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onReset: () => void }) {
  return <Modal onClose={onClose}><div className="auth-modal"><div className="auth-mark"><img src={logoPath} alt="XYCO STORE" /></div><span className="section-kicker">Welcome to XYCO STORE</span><h2>{mode === 'login' ? 'Your apps, together.' : 'Join the app community.'}</h2><p>{mode === 'login' ? 'Sign in to save apps, publish releases, and keep your library close.' : 'Create an account to discover, review, and publish apps.'}</p><div className="auth-tabs"><button className={mode === 'login' ? 'active' : ''} onClick={() => onModeChange('login')}>Sign in</button><button className={mode === 'signup' ? 'active' : ''} onClick={() => onModeChange('signup')}>Create account</button></div><form className="auth-form" onSubmit={onSubmit}>{mode === 'signup' && <label>Username<input value={username} onChange={(event: ChangeEvent<HTMLInputElement>) => onUsername(event.target.value)} placeholder="How should we call you?" required minLength={2} /></label>}<label>Email address<input type="email" value={email} onChange={(event: ChangeEvent<HTMLInputElement>) => onEmail(event.target.value)} placeholder="you@example.com" required /></label><label>Password<input type="password" value={password} onChange={(event: ChangeEvent<HTMLInputElement>) => onPassword(event.target.value)} placeholder="At least 6 characters" minLength={6} required /></label>{error && <p className={`form-message ${error.startsWith('If') ? 'success' : 'error'}`}><AlertCircle size={14} /> {error}</p>}<button className="button button-primary full-button" type="submit" disabled={busy}>{busy ? <><span className="button-spinner" /> Working…</> : mode === 'login' ? <><LogIn size={16} /> Sign in</> : <><UserPlus size={16} /> Create account</>}</button>{mode === 'login' && <button className="text-button centered-button" type="button" onClick={onReset}>Forgot password?</button>}</form></div></Modal>;
}

export default App;
