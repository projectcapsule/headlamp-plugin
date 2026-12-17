export const ALL_MANAGED_RESOURCES = '__all__';
export const CLUSTER_SCOPED_RESOURCES = '-';

const QUERY_PARAMS = { namespace: 'managedNamespace', kind: 'managedKind' } as const;

export interface ManagedResourceFilterValues {
  namespace: string;
  kind: string;
}

export interface ManagedResourceFilterOptions {
  namespaces: string[];
  kinds: string[];
}

function resourceNamespace(item: any): string {
  const data = item?.jsonData || item || {};
  return data.metadata?.namespace || data.namespace || CLUSTER_SCOPED_RESOURCES;
}

function resourceKind(item: any): string {
  return item?.kind || item?.jsonData?.kind || item?.constructor?.kind || 'Unknown';
}

/** Options always come from the full reported inventory, independently of active filters. */
export function managedResourceFilterOptions(items: any[]): ManagedResourceFilterOptions {
  const namespaces = [...new Set(items.map(resourceNamespace))];
  return {
    namespaces: namespaces.sort((left, right) =>
      left === CLUSTER_SCOPED_RESOURCES
        ? 1
        : right === CLUSTER_SCOPED_RESOURCES
        ? -1
        : left.localeCompare(right)
    ),
    kinds: [...new Set(items.map(resourceKind))].sort((left, right) => left.localeCompare(right)),
  };
}

/** Stale links fall back independently; valid filters can legitimately have no joint matches. */
export function managedResourceFiltersFromSearch(
  search: string,
  options: ManagedResourceFilterOptions
): ManagedResourceFilterValues {
  const params = new URLSearchParams(search);
  const namespace = params.get(QUERY_PARAMS.namespace);
  const kind = params.get(QUERY_PARAMS.kind);
  return {
    namespace:
      namespace && options.namespaces.includes(namespace) ? namespace : ALL_MANAGED_RESOURCES,
    kind: kind && options.kinds.includes(kind) ? kind : ALL_MANAGED_RESOURCES,
  };
}

/** Replace just one inventory parameter, retaining the other selector and unrelated query state. */
export function managedResourceFilterSearch(
  search: string,
  field: keyof ManagedResourceFilterValues,
  value: string
): string {
  const params = new URLSearchParams(search);
  if (value === ALL_MANAGED_RESOURCES) params.delete(QUERY_PARAMS[field]);
  else params.set(QUERY_PARAMS[field], value);
  return params.toString();
}

export function filterManagedResources<T>(items: T[], filters: ManagedResourceFilterValues): T[] {
  if (filters.namespace === ALL_MANAGED_RESOURCES && filters.kind === ALL_MANAGED_RESOURCES)
    return items;
  const filtered = items.filter(
    item =>
      (filters.namespace === ALL_MANAGED_RESOURCES ||
        resourceNamespace(item) === filters.namespace) &&
      (filters.kind === ALL_MANAGED_RESOURCES || resourceKind(item) === filters.kind)
  );
  return filtered.length === items.length ? items : filtered;
}
