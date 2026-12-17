import { sha256 } from '@noble/hashes/sha2.js';
import type { ProcessedItem } from '../../resources/tenantResources';

/** Capsule's FNV-1a 64-bit parent identity, encoded in base 36. */
export function replicationFieldOwnerPrefix(name: string, namespace?: string): string {
  let hash = BigInt('14695981039346656037');
  for (const byte of new TextEncoder().encode(`${namespace || 'Cluster'}\0${name}`)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * BigInt('1099511628211'));
  }
  return hash.toString(36);
}

/** Matches Capsule 0.16's 128-byte bound, UTF-8 truncation and SHA-256 suffix. */
export function replicationFieldManager(
  prefix: string,
  item: Pick<ProcessedItem, 'namespace' | 'tenant' | 'origin'>
): string {
  const manager = `${prefix}/${item.namespace || ''}/${item.tenant || ''}/${item.origin || ''}/`;
  const bytes = new TextEncoder().encode(manager);
  if (bytes.length <= 128) return manager;
  const checksum = Array.from(sha256(bytes).slice(0, 16), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  let end = 94;
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end--;
  return `${new TextDecoder().decode(bytes.slice(0, end))}/${checksum}/`;
}

/** All recorded origins of the selected physical target may own applied fields. */
export function replicationTargetManagers(source: any, target: any): string[] {
  const data = source?.jsonData || source || {};
  const object = target?.jsonData || target || {};
  const metadata = object.metadata || object;
  if (!data.metadata?.name) return [];
  const prefix = replicationFieldOwnerPrefix(data.metadata.name, data.metadata.namespace);
  const apiVersion = object.apiVersion || 'v1';
  const group = apiVersion.includes('/') ? apiVersion.split('/')[0] : '';
  return (data.status?.processedItems || [])
    .filter(
      (entry: ProcessedItem) =>
        entry.name === metadata.name &&
        entry.kind === object.kind &&
        (entry.group || '') === group &&
        (entry.status?.clusterScoped ? '' : entry.namespace || '') === (metadata.namespace || '')
    )
    .map((entry: ProcessedItem) => replicationFieldManager(prefix, entry));
}
