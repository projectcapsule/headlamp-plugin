import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  replicationFieldManager,
  replicationFieldOwnerPrefix,
  replicationTargetManagers,
} from './replicationFieldManagers';
import { selectReplicationManagedFields } from './ssaDiff';

describe('Capsule replication field managers', () => {
  it('matches upstream parent identity compatibility vectors', () => {
    expect(replicationFieldOwnerPrefix('replication')).toBe('3bzzrpaonu5zb');
    expect(replicationFieldOwnerPrefix('replication', 'tenant-a')).toBe('2elz2dfz41umt');
    expect(replicationFieldOwnerPrefix('replication', 'tenant-b')).toBe('2883zttmw7ldw');
  });

  it.each([127, 128, 129, 300])(
    'preserves or bounds a %i-byte manager exactly as Capsule does',
    length => {
      const prefix = '3bzzrpaonu5zb';
      const item = { namespace: 'namespace', tenant: 'tenant', origin: '' };
      item.origin = 'x'.repeat(length - `${prefix}/namespace/tenant//`.length);
      const legacy = `${prefix}/${item.namespace}/${item.tenant}/${item.origin}/`;
      const manager = replicationFieldManager(prefix, item);
      if (length <= 128) expect(manager).toBe(legacy);
      else {
        const checksum = createHash('sha256').update(legacy).digest('hex').slice(0, 32);
        expect(manager).toBe(`${legacy.slice(0, 94)}/${checksum}/`);
        expect(Buffer.byteLength(manager)).toBe(128);
      }
    }
  );

  it('does not split UTF-8 and distinguishes names differing beyond the readable prefix', () => {
    const item = { namespace: 'n'.repeat(63), tenant: '界'.repeat(100), origin: '0/raw-0' };
    const manager = replicationFieldManager('3bzzrpaonu5zb', item);
    expect(Buffer.byteLength(manager)).toBeLessThanOrEqual(128);
    expect(manager).not.toContain('�');
    expect(replicationFieldManager('3bzzrpaonu5zb', { ...item, origin: '0/raw-1' })).not.toBe(
      manager
    );
  });

  it('selects all exact target origins, including checksummed names, and excludes other Apply managers', () => {
    const namespace = 'n'.repeat(63);
    const target = {
      apiVersion: 'v1',
      kind: 'ConfigMap',
      metadata: { name: 'settings', namespace },
    };
    const entries = ['0/raw-0', '1/generator-0-0'].map(origin => ({
      kind: 'ConfigMap',
      name: 'settings',
      namespace,
      tenant: 't'.repeat(63),
      origin,
    }));
    const source = {
      metadata: { name: 'replication' },
      status: {
        processedItems: [
          ...entries,
          { ...entries[0], name: 'other' },
          { ...entries[0], group: 'example.com' },
          { ...entries[0], namespace: 'other' },
        ],
      },
    };
    const expected = entries.map(entry => replicationFieldManager('3bzzrpaonu5zb', entry));
    expect(replicationTargetManagers({ jsonData: source }, target)).toEqual(expected);
    const selected = selectReplicationManagedFields(
      [
        { manager: 'kubectl', operation: 'Apply' },
        { manager: 'other-parent/target/tenant/0/raw-0/', operation: 'Apply' },
        ...expected.map(manager => ({ manager, operation: 'Apply' })),
        { manager: expected[0], operation: 'Update' },
        { manager: 'projectcapsule.dev/resource/controller', operation: 'Update' },
      ],
      expected
    );
    expect(selected.map(field => field.manager)).toEqual([
      ...expected,
      'projectcapsule.dev/resource/controller',
    ]);
  });

  it('uses cluster-scoped target identity without losing the recorded manager namespace', () => {
    const entry = {
      group: '',
      kind: 'ClusterRole',
      name: 'reader',
      namespace: 'recorded',
      origin: '0/raw-0',
      status: { clusterScoped: true },
    };
    const source = { metadata: { name: 'replication' }, status: { processedItems: [entry] } };
    expect(
      replicationTargetManagers(source, {
        apiVersion: 'rbac.authorization.k8s.io/v1',
        kind: 'ClusterRole',
        metadata: { name: 'reader' },
      })
    ).toEqual([]);
    entry.group = 'rbac.authorization.k8s.io';
    expect(
      replicationTargetManagers(source, {
        apiVersion: 'rbac.authorization.k8s.io/v1',
        kind: 'ClusterRole',
        metadata: { name: 'reader' },
      })
    ).toEqual([replicationFieldManager('3bzzrpaonu5zb', entry)]);
    expect(selectReplicationManagedFields([{ manager: 'kubectl', operation: 'Apply' }])).toEqual(
      []
    );
  });
});
