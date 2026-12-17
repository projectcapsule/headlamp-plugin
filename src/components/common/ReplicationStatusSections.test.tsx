// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReplicationHealthSection, ReplicationTriggersSection } from './ReplicationStatusSections';

vi.mock('./AnchoredSectionBox', () => ({
  AnchoredSectionBox: ({ title, children }: any) => (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  ),
}));
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  SimpleTable: ({ columns, data }: any) => (
    <table>
      <tbody>
        {data.map((row: any, index: number) => (
          <tr key={index}>
            {columns.map((column: any) => (
              <td key={column.label}>{column.getter(row)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));
afterEach(cleanup);

describe('replication detail sections', () => {
  it('shows useful defaults for older objects without the optional 0.16 fields', () => {
    render(
      <>
        <ReplicationHealthSection item={{}} />
        <ReplicationTriggersSection item={{}} />
      </>
    );
    expect(screen.getByText('Apply only')).toBeTruthy();
    expect(screen.getByText('No watch triggers configured.')).toBeTruthy();
  });

  it('shows namespaced watch scope, core API groups, operations, timing and full CEL', () => {
    render(
      <ReplicationTriggersSection
        item={{
          jsonData: {
            metadata: { namespace: 'team-source' },
            spec: {
              triggers: [
                {
                  name: 'config-change',
                  operations: ['*'],
                  apiGroups: [''],
                  apiVersions: ['v1'],
                  resources: ['configmaps'],
                  matchConditions: [
                    { name: 'data-change', expression: 'object.data != oldObject.data' },
                  ],
                },
              ],
            },
            status: {
              trigger: { observedRequest: 'request-123', lastTriggeredAt: '2026-12-17T10:00:00Z' },
            },
          },
        }}
      />
    );
    for (const value of [
      'config-change',
      'CREATE, UPDATE, DELETE',
      'core',
      'team-source',
      'request-123',
      '10s',
      'object.data != oldObject.data',
    ]) {
      expect(screen.getByText(value)).toBeTruthy();
    }
  });

  it('shows global source selectors and health diagnostics with custom CEL overrides', () => {
    const item = {
      spec: {
        triggers: [
          { name: 'global-change', namespaceSelector: { matchLabels: { environment: 'dev' } } },
        ],
        healthChecks: {
          wait: true,
          expressions: [
            {
              apiVersion: 'apps/v1',
              kind: 'Deployment',
              current: 'status.readyReplicas == spec.replicas',
            },
          ],
        },
      },
      status: {
        conditions: [{ type: 'Healthy', status: 'False', message: 'Target rollout failed' }],
        health: { failed: true, cursor: 3 },
      },
    };
    render(
      <>
        <ReplicationTriggersSection item={item} />
        <ReplicationHealthSection item={item} />
      </>
    );
    expect(screen.getByText('environment=dev')).toBeTruthy();
    expect(screen.getByText('Unhealthy')).toBeTruthy();
    expect(screen.getByText('Target rollout failed')).toBeTruthy();
    expect(screen.getByText('5m')).toBeTruthy();
    expect(screen.getByText('status.readyReplicas == spec.replicas')).toBeTruthy();
  });
});
