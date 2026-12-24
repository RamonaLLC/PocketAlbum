export type CollectionCategory = 'coins' | 'bullion' | 'colonials' | 'commemoratives';
export type SeriesCategory = 'coins' | 'commemoratives';
type InventoryOverlay = {
  type: 'detail' | 'add' | 'edit';
  itemId?: string;
  group?: string;
  parentDetail?: boolean;
};
type CatalogRoute = { page: 'catalog'; category: CollectionCategory; denominationId?: string; inventory?: InventoryOverlay };
type SeriesRoute = {
  page: 'album' | 'add';
  category: SeriesCategory;
  seriesId: string;
  denominationId?: string;
  issueId?: string;
  kind?: 'date' | 'variety' | 'error';
  overlay?: {
    type: 'stack' | 'dates' | 'choice' | 'detail' | 'edit';
    issueId?: string;
    coinId?: string;
    stackId?: string;
  };
};
type SectionRoute = { page: 'section'; category: CollectionCategory; tab: 'leaderboards' | 'chat' | 'news' };
export type AlbumRoute = CatalogRoute | SeriesRoute | SectionRoute;

export function albumRoute(): AlbumRoute | null {
  const route = window.history.state?.pocketAlbumRoute;
  return route?.category && ['catalog', 'album', 'add', 'section'].includes(route.page) ? route : null;
}

function writeRoute(route: AlbumRoute, replace: boolean) {
  const state = { ...window.history.state, pocketAlbumRoute: route };
  if (replace) window.history.replaceState(state, '');
  else window.history.pushState(state, '');
}

export function goToCatalog(category: CollectionCategory, denominationId?: string, replace = false) {
  writeRoute({ page: 'catalog', category, denominationId }, replace);
}

export function goToSection(tab: SectionRoute['tab'], category: CollectionCategory) {
  writeRoute({ page: 'section', tab, category }, false);
}

export function pushInventoryOverlay(category: 'colonials' | 'bullion', inventory: InventoryOverlay) {
  writeRoute({ page: 'catalog', category, inventory }, false);
}

export function returnFromInventoryOverlay(category: 'colonials' | 'bullion', type: InventoryOverlay['type']) {
  const route = albumRoute();
  if (route?.page !== 'catalog' || route.category !== category || route.inventory?.type !== type) return false;
  window.history.back();
  return true;
}

export function pushAlbumRoute(route: Omit<SeriesRoute, 'category'> & { category?: SeriesCategory }, replace = false) {
  const current = albumRoute();
  const category = route.category ?? (current?.category === 'commemoratives' ? 'commemoratives' : 'coins');
  if (route.page === 'album' && (current?.page !== 'catalog' || current.category !== category)) {
    goToCatalog(category, route.denominationId);
  }
  writeRoute({ ...route, category }, replace);
}

export function pushAlbumOverlay(overlay: NonNullable<SeriesRoute['overlay']>, replace = false) {
  const route = albumRoute();
  if (!route || route.page !== 'album') return;
  writeRoute({ ...route, overlay }, replace);
}

export function returnFromAlbumOverlay(type: NonNullable<SeriesRoute['overlay']>['type'], seriesId: string) {
  const route = albumRoute();
  if (!route || route.page !== 'album' || route.seriesId !== seriesId || route.overlay?.type !== type) return false;
  window.history.back();
  return true;
}

export function returnFromAlbumRoute(page: SeriesRoute['page'], seriesId: string, category?: SeriesCategory) {
  const route = albumRoute();
  if (!route || route.page === 'catalog' || route.page === 'section' || route.page !== page
    || route.seriesId !== seriesId || (category && route.category !== category)) return false;
  window.history.back();
  return true;
}
