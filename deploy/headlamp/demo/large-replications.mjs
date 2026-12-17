// Two namespaces times 65 objects gives each replication a 130-target inventory.
// Print Kubernetes JSON to stdout; generated objects stay outside the repository.
const rawItems = Array.from({ length: 65 }, (_, index) => ({
  apiVersion: 'v1',
  kind: 'ConfigMap',
  metadata: { name: `large-inventory-${String(index + 1).padStart(3, '0')}` },
  data: { item: String(index + 1) },
}));
const common = {
  resyncPeriod: '10m',
  serviceAccount: { name: 'demo-replicator', namespace: 'capsule-demo-source' },
};
const policy = { creation: 'Owner', deletion: 'Remove', force: false, protect: false };
process.stdout.write(
  JSON.stringify({
    apiVersion: 'v1',
    kind: 'List',
    items: [
      {
        apiVersion: 'capsule.clastix.io/v1beta2',
        kind: 'GlobalTenantResource',
        metadata: { name: 'demo-large-global' },
        spec: {
          ...common,
          tenantSelector: { matchLabels: { 'headlamp-demo': 'capsule-016' } },
          resources: [{ policy, rawItems }],
        },
      },
      {
        apiVersion: 'capsule.clastix.io/v1beta2',
        kind: 'TenantResource',
        metadata: { name: 'demo-large-tenant', namespace: 'capsule-demo-source' },
        spec: {
          ...common,
          serviceAccount: { name: 'demo-replicator' },
          resources: [
            {
              policy,
              rawItems: rawItems.map(item => ({
                ...item,
                metadata: { name: `tr-${item.metadata.name}` },
              })),
            },
          ],
        },
      },
    ],
  })
);
