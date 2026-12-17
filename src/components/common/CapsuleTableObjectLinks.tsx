import { CapsuleNamespaceLink } from './CapsuleObjectLink';

/** Apply the same side-tab behavior to explicit and built-in Namespace columns. */
export function capsuleTableObjectLinks({ id, columns }: { id?: string; columns: any[] }) {
  if (!id?.startsWith('capsule-')) return columns;
  return columns.map(column => {
    if (column !== 'namespace' && column?.id !== 'namespace') return column;
    const namespaceColumn =
      column === 'namespace'
        ? {
            id: 'namespace',
            label: 'Namespace',
            getValue: (item: any) => item.getNamespace?.() || item.metadata?.namespace || '',
            filterVariant: 'multi-select',
          }
        : column;
    return {
      ...namespaceColumn,
      render: (item: any) => {
        const value = namespaceColumn.getValue?.(item);
        const name =
          typeof value === 'string' && !['—', '-', 'Cluster', 'Cluster-scoped'].includes(value)
            ? value
            : undefined;
        return name ? <CapsuleNamespaceLink name={name} cluster={item.cluster} /> : value || '—';
      },
    };
  });
}
