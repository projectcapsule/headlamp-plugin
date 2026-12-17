import { describe, expect, it } from 'vitest';
import {
  ALL_MANAGED_RESOURCES,
  CLUSTER_SCOPED_RESOURCES,
  filterManagedResources,
  managedResourceFilterOptions,
  managedResourceFilterSearch,
  managedResourceFiltersFromSearch,
} from './managedResourceFilters';

const inventory = [
  { kind: 'Secret', name: 'credentials', namespace: 'alpha' },
  { kind: 'ConfigMap', name: 'settings', namespace: 'beta' },
  { jsonData: { kind: 'ConfigMap', metadata: { name: 'settings', namespace: 'alpha' } } },
  { kind: 'ClusterRole', metadata: { name: 'viewer' } },
];

describe('shareable managed resource filters', () => {
  it('builds stable options from the entire inventory, including cluster-scoped targets', () => {
    expect(managedResourceFilterOptions(inventory)).toEqual({
      namespaces: ['alpha', 'beta', CLUSTER_SCOPED_RESOURCES],
      kinds: ['ClusterRole', 'ConfigMap', 'Secret'],
    });
  });

  it('initializes both selectors from a direct URL and combines them with AND', () => {
    const filters = managedResourceFiltersFromSearch(
      '?managedNamespace=alpha&managedKind=ConfigMap',
      managedResourceFilterOptions(inventory)
    );
    expect(filters).toEqual({ namespace: 'alpha', kind: 'ConfigMap' });
    expect(filterManagedResources(inventory, filters)).toEqual([inventory[2]]);
    expect(filterManagedResources(inventory, { namespace: 'beta', kind: 'Secret' })).toEqual([]);
  });

  it('distinguishes cluster scope from all namespaces', () => {
    const options = managedResourceFilterOptions(inventory);
    const filters = managedResourceFiltersFromSearch('?managedNamespace=-', options);
    expect(filterManagedResources(inventory, filters)).toEqual([inventory[3]]);
    expect(
      filterManagedResources(inventory, {
        namespace: ALL_MANAGED_RESOURCES,
        kind: ALL_MANAGED_RESOURCES,
      })
    ).toEqual(inventory);
  });

  it('falls back independently for stale filters and retains a pending valid URL until inventory loads', () => {
    const options = managedResourceFilterOptions(inventory);
    expect(
      managedResourceFiltersFromSearch('?managedNamespace=gone&managedKind=Secret', options)
    ).toEqual({ namespace: ALL_MANAGED_RESOURCES, kind: 'Secret' });
    expect(
      managedResourceFiltersFromSearch('?managedNamespace=alpha&managedKind=gone', options)
    ).toEqual({ namespace: 'alpha', kind: ALL_MANAGED_RESOURCES });
    const search = '?managedNamespace=alpha&managedKind=Secret';
    expect(managedResourceFiltersFromSearch(search, managedResourceFilterOptions([]))).toEqual({
      namespace: ALL_MANAGED_RESOURCES,
      kind: ALL_MANAGED_RESOURCES,
    });
    expect(
      filterManagedResources(inventory, managedResourceFiltersFromSearch(search, options))
    ).toEqual([inventory[0]]);
  });

  it('changes only one parameter and removes All selections while preserving unrelated query state', () => {
    const original = '?resource=requests.cpu&tab=inventory&managedKind=Secret';
    const selected = managedResourceFilterSearch(original, 'namespace', 'alpha');
    expect(new URLSearchParams(selected).get('managedNamespace')).toBe('alpha');
    expect(new URLSearchParams(selected).get('managedKind')).toBe('Secret');
    const cleared = managedResourceFilterSearch(selected, 'namespace', ALL_MANAGED_RESOURCES);
    expect(cleared).toBe(original.slice(1));
    expect(managedResourceFilterSearch(cleared, 'kind', ALL_MANAGED_RESOURCES)).toBe(
      'resource=requests.cpu&tab=inventory'
    );
  });

  it('filters a 130-object inventory without losing nonmatching options', () => {
    const large = Array.from({ length: 130 }, (_, index) => ({
      kind: index % 2 ? 'Secret' : 'ConfigMap',
      namespace: index < 65 ? 'alpha' : 'beta',
      name: `item-${index}`,
    }));
    expect(filterManagedResources(large, { namespace: 'alpha', kind: 'Secret' })).toHaveLength(32);
    expect(managedResourceFilterOptions(large).kinds).toEqual(['ConfigMap', 'Secret']);
  });
});
