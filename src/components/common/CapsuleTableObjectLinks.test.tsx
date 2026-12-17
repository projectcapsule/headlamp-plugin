import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CapsuleNamespaceLink } from './CapsuleObjectLink';
import { capsuleTableObjectLinks } from './CapsuleTableObjectLinks';

vi.mock('./CapsuleObjectLink', () => ({ CapsuleNamespaceLink: () => null }));

describe('Capsule Namespace table cells', () => {
  it('converts built-in columns and keeps filtering and the row cluster', () => {
    const [column] = capsuleTableObjectLinks({
      id: 'capsule-tenant-resources',
      columns: ['namespace'],
    });
    const item = { getNamespace: () => 'team', cluster: 'remote' };
    expect(column.getValue(item)).toBe('team');
    expect(column.filterVariant).toBe('multi-select');
    const link = column.render(item) as ReactElement<any>;
    expect(link.type).toBe(CapsuleNamespaceLink);
    expect(link.props).toEqual({ name: 'team', cluster: 'remote' });
  });

  it('uses the displayed Namespace value for explicit columns and preserves other cells', () => {
    const name = { id: 'name', render: vi.fn() };
    const namespace = {
      id: 'namespace',
      getValue: (item: any) => item.targetNamespace,
      filterVariant: 'select',
    };
    const columns = capsuleTableObjectLinks({
      id: 'capsule-overview-events',
      columns: [name, namespace],
    });
    expect(columns[0]).toBe(name);
    expect(columns[1].filterVariant).toBe('select');
    expect(
      columns[1].render({ targetNamespace: 'target', metadata: { namespace: 'event-source' } })
        .props.name
    ).toBe('target');
    expect(columns[1].render({ targetNamespace: 'Cluster-scoped' })).toBe('Cluster-scoped');
  });

  it('leaves tables outside Capsule untouched', () => {
    const columns = ['namespace'];
    expect(capsuleTableObjectLinks({ id: 'headlamp-pods', columns })).toBe(columns);
  });
});
