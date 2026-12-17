import { getNodesBounds, getViewportForBounds } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import {
  buildManagedResourceFlowGraph,
  managedResourceFlowMinZoom,
  managedResourceKey,
} from './ManagedResourceFlow';

describe('managed resource flow', () => {
  it('keeps node identities and positions stable when reported inventory order changes', () => {
    const item = { kind: 'GlobalTenantResource', metadata: { name: 'stable' } };
    const applied = Array.from({ length: 130 }, (_, index) => ({
      apiVersion: 'v1',
      kind: 'ConfigMap',
      name: `item-${index}`,
      namespace: `namespace-${index % 3}`,
    }));
    const graph = buildManagedResourceFlowGraph(item, applied, []);
    const reordered = buildManagedResourceFlowGraph(item, [...applied].reverse(), []);
    expect(reordered.nodes.map(({ id, position }) => ({ id, position }))).toEqual(
      graph.nodes.map(({ id, position }) => ({ id, position }))
    );
  });
  it.each(['TenantResource', 'GlobalTenantResource'])(
    'keeps all 130 targets visible in a fitted %s graph',
    kind => {
      const applied = Array.from({ length: 130 }, (_, index) => ({
        apiVersion: 'v1',
        kind: 'ConfigMap',
        name: `item-${index}`,
        namespace: index < 65 ? 'alpha' : 'beta',
      }));
      const graph = buildManagedResourceFlowGraph(
        { kind, metadata: { name: 'large' } },
        applied,
        []
      );
      expect(graph.nodes.filter(node => node.type === 'managedObject')).toHaveLength(130);
      expect(new Set(graph.nodes.map(node => node.id)).size).toBe(graph.nodes.length);
      expect(
        graph.edges.filter(
          edge =>
            edge.target.startsWith('managed-') && !edge.target.startsWith('managed-namespace-')
        )
      ).toHaveLength(130);
      const bounds = getNodesBounds(graph.nodes);
      // The old four-row strip exceeded 9,000px for a TenantResource.
      expect(bounds.width).toBeLessThan(4000);
      expect(
        graph.nodes.every(
          node =>
            Number.isFinite(node.position.x) &&
            Number.isFinite(node.position.y) &&
            node.initialWidth &&
            node.initialHeight
        )
      ).toBe(true);
      for (const [width, height] of [
        [320, 330],
        [1200, 590],
      ]) {
        const viewport = getViewportForBounds(
          bounds,
          width,
          height,
          managedResourceFlowMinZoom(graph.nodes),
          1,
          '12%'
        );
        expect(bounds.x * viewport.zoom + viewport.x).toBeGreaterThanOrEqual(0);
        expect(bounds.y * viewport.zoom + viewport.y).toBeGreaterThanOrEqual(0);
        expect((bounds.x + bounds.width) * viewport.zoom + viewport.x).toBeLessThanOrEqual(width);
        expect((bounds.y + bounds.height) * viewport.zoom + viewport.y).toBeLessThanOrEqual(height);
      }
    }
  );

  it('fits a graph with 130 separate Namespace branches below the former 20% zoom floor', () => {
    const applied = Array.from({ length: 130 }, (_, index) => ({
      apiVersion: 'v1',
      kind: 'ConfigMap',
      name: 'settings',
      namespace: `namespace-${index}`,
    }));
    const graph = buildManagedResourceFlowGraph(
      { kind: 'GlobalTenantResource', metadata: { name: 'wide-scope' } },
      applied,
      []
    );
    expect(graph.nodes.filter(node => node.type === 'namespace')).toHaveLength(130);
    const bounds = getNodesBounds(graph.nodes);
    const minZoom = managedResourceFlowMinZoom(graph.nodes);
    const viewport = getViewportForBounds(bounds, 1000, 720, minZoom, 1, '12%');
    expect(minZoom).toBeLessThan(0.02);
    expect(bounds.height * viewport.zoom).toBeLessThan(720);
  });

  it('links every managed resource to its TenantResource with animated edges', () => {
    const item = {
      apiVersion: 'capsule.clastix.io/v1beta2',
      kind: 'TenantResource',
      metadata: { name: 'defaults', namespace: 'capsule-system' },
    };
    const applied = [
      { apiVersion: 'v1', kind: 'ConfigMap', name: 'settings', namespace: 'green' },
      { apiVersion: 'apps/v1', kind: 'Deployment', name: 'web', namespace: 'green' },
    ];
    const graph = buildManagedResourceFlowGraph(item, applied, []);

    expect(graph.nodes).toHaveLength(3);
    expect(graph.edges).toHaveLength(2);
    expect(graph.edges.every(edge => edge.animated)).toBe(true);
    expect(graph.edges.every(edge => edge.source === 'capsule-replication-source')).toBe(true);
    expect(graph.nodes[0].position.y + 88 / 2).toBe(
      (graph.nodes[1].position.y + 78 / 2 + graph.nodes[2].position.y + 78 / 2) / 2
    );
  });

  it('uses top-level descriptor identity and highlights the selected resource', () => {
    const descriptor = {
      apiVersion: 'v1',
      kind: 'Secret',
      name: 'credentials',
      namespace: 'solar',
    };
    const key = managedResourceKey(descriptor);
    const graph = buildManagedResourceFlowGraph(
      { kind: 'GlobalTenantResource', metadata: { name: 'global-defaults' } },
      [descriptor],
      [],
      key
    );

    expect(key).toBe('v1/Secret/solar/credentials');
    expect(graph.nodes.find(node => node.type === 'managedObject')?.data.selected).toBe(true);
  });

  it('groups GlobalTenantResource managed objects into namespace branches', () => {
    const graph = buildManagedResourceFlowGraph(
      { kind: 'GlobalTenantResource', metadata: { name: 'global-defaults' } },
      [
        { apiVersion: 'v1', kind: 'Secret', name: 'zeta-token', namespace: 'zeta' },
        { apiVersion: 'v1', kind: 'ConfigMap', name: 'alpha-settings', namespace: 'alpha' },
        { apiVersion: 'v1', kind: 'Service', name: 'alpha-api', namespace: 'alpha' },
      ],
      []
    );

    const source = graph.nodes.find(node => node.type === 'replicationSource');
    const namespaces = graph.nodes.filter(node => node.type === 'namespace');
    const resources = graph.nodes.filter(node => node.type === 'managedObject');

    expect(namespaces.map(node => node.data.name)).toEqual(['alpha', 'zeta']);
    expect(namespaces.map(node => node.data.count)).toEqual([2, 1]);
    expect(graph.edges.filter(edge => edge.source === source?.id).map(edge => edge.target)).toEqual(
      namespaces.map(node => node.id)
    );

    resources.forEach(resource => {
      const namespace = namespaces.find(node => node.data.name === resource.data.namespace);
      expect(graph.edges).toContainEqual(
        expect.objectContaining({ source: namespace?.id, target: resource.id, animated: true })
      );
      expect(resource.position.x).toBeGreaterThan(namespace?.position.x || 0);
    });
  });

  it('keeps TenantResource managed objects directly connected to their source', () => {
    const graph = buildManagedResourceFlowGraph(
      { kind: 'TenantResource', metadata: { name: 'defaults', namespace: 'alpha' } },
      [{ apiVersion: 'v1', kind: 'ConfigMap', name: 'settings', namespace: 'alpha' }],
      []
    );

    expect(graph.nodes.some(node => node.type === 'namespace')).toBe(false);
    expect(graph.edges).toEqual([
      expect.objectContaining({
        source: 'capsule-replication-source',
        target: expect.stringContaining('managed-'),
      }),
    ]);
  });

  it('places declared dependencies left of the replication source and animates their state', () => {
    const graph = buildManagedResourceFlowGraph(
      {
        kind: 'TenantResource',
        metadata: { name: 'consumer', namespace: 'solar-test' },
      },
      [],
      [],
      undefined,
      [
        {
          color: 'success',
          kind: 'TenantResource',
          message: 'ready',
          name: 'base',
          namespace: 'solar-test',
          state: 'Ready',
        },
      ]
    );

    const source = graph.nodes.find(node => node.type === 'replicationSource');
    const dependency = graph.nodes.find(node => node.type === 'dependency');
    expect(dependency?.position.x).toBeLessThan(source?.position.x || 0);
    expect(source?.data.hasDependencies).toBe(true);
    expect(graph.edges).toEqual([
      expect.objectContaining({
        animated: true,
        source: dependency?.id,
        target: source?.id,
      }),
    ]);
  });
});
