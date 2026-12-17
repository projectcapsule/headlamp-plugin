import { describe, expect, it } from 'vitest';
import {
  replicationControls,
  replicationHealthState,
  replicationSelector,
} from './replicationStatus';

describe('replication health', () => {
  const healthy = {
    metadata: { generation: 2 },
    spec: { healthChecks: { wait: true } },
    status: {
      health: { observedGeneration: 2 },
      conditions: [
        { type: 'Healthy', status: 'True', observedGeneration: 2, message: 'All targets healthy' },
      ],
    },
  };

  it('keeps omitted and explicitly disabled health checks in apply-only mode', () => {
    expect(replicationHealthState({}).label).toBe('Apply only');
    expect(
      replicationHealthState({ ...healthy, spec: { healthChecks: { wait: false } } }).label
    ).toBe('Apply only');
  });

  it('normalizes wrappers and honors the current Healthy condition', () => {
    expect(replicationHealthState(healthy)).toMatchObject({ label: 'Healthy', color: 'success' });
    expect(replicationHealthState({ jsonData: healthy })).toEqual(replicationHealthState(healthy));
    expect(replicationControls({ jsonData: healthy }).spec).toEqual(healthy.spec);
  });

  it('does not treat stale health or stale conditions as current health', () => {
    expect(replicationHealthState({ ...healthy, metadata: { generation: 3 } }).label).toBe(
      'Reconciling'
    );
    expect(
      replicationHealthState({
        ...healthy,
        status: { ...healthy.status, health: { observedGeneration: 1 } },
      }).label
    ).toBe('Reconciling');
  });

  it('keeps application, failed checks and unknown assessments distinct', () => {
    expect(
      replicationHealthState({
        ...healthy,
        status: { ...healthy.status, health: { observedGeneration: 2, applying: true } },
      }).label
    ).toBe('Applying');
    expect(
      replicationHealthState({
        ...healthy,
        status: {
          conditions: [
            {
              type: 'Healthy',
              status: 'False',
              observedGeneration: 2,
              message: 'Rollout timed out',
            },
          ],
        },
      })
    ).toMatchObject({ label: 'Unhealthy', message: 'Rollout timed out' });
    expect(
      replicationHealthState({
        spec: healthy.spec,
        status: { health: { failed: true, pending: false } },
      }).label
    ).toBe('Unknown');
    expect(replicationHealthState({ spec: healthy.spec }).label).toBe('Unknown');
    expect(
      replicationHealthState({
        spec: healthy.spec,
        status: {
          conditions: [{ type: 'Healthy', status: 'Unknown', reason: 'HealthCheckProgressing' }],
        },
      }).label
    ).toBe('Checking');
  });
});

describe('replication trigger selectors', () => {
  it('renders all label selector operators without hiding source scope', () => {
    expect(replicationSelector()).toBe('All');
    expect(
      replicationSelector({
        matchLabels: { z: 'last', a: 'first' },
        matchExpressions: [
          { key: 'env', operator: 'In', values: ['dev', 'prod'] },
          { key: 'tier', operator: 'NotIn', values: ['system'] },
          { key: 'enabled', operator: 'Exists' },
          { key: 'excluded', operator: 'DoesNotExist' },
        ],
      })
    ).toBe('a=first, z=last, env in (dev, prod), tier notin (system), enabled, !excluded');
  });
});
