// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import React from 'react';
import { Router } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ManagedResources } from './ManagedResources';

const mocks = vi.hoisted(() => ({ apiGet: vi.fn(), request: vi.fn(), cancel: vi.fn() }));
vi.mock('../../resources/tenantResources', async () =>
  vi.importActual('../../resources/tenantResources.helpers')
);
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request: mocks.request },
  K8s: {
    ResourceClasses: {
      ConfigMap: { apiGet: mocks.apiGet },
      Secret: { apiGet: mocks.apiGet },
      ClusterRole: { apiGet: mocks.apiGet },
    },
  },
}));
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: () => null,
  ResourceListView: ({ data }: any) => (
    <div data-testid="inventory">
      {data.map((item: any) => (
        <div key={`${item.metadata.namespace}/${item.kind}/${item.metadata.name}`}>
          {`${item.metadata.namespace || '-'}/${item.kind}/${item.metadata.name}`}
        </div>
      ))}
    </div>
  ),
}));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  DateLabel: () => null,
  SimpleTable: () => null,
}));
vi.mock('@kinvolk/headlamp-plugin/lib/lib/k8s/crd', () => ({ makeCustomResourceClass: vi.fn() }));
vi.mock('./AnchoredSectionBox', () => ({
  AnchoredSectionBox: ({ title, children }: any) => (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  ),
}));
vi.mock('./SectionAnchor', () => ({
  anchoredResourceListHeaderProps: vi.fn(),
  AnchoredSubheading: ({ title }: any) => <h3>{title}</h3>,
}));
vi.mock('./ManagedResourceFlow', async () => ({
  ...(await vi.importActual('./ManagedResourceFlow')),
  ManagedResourceFlow: ({ applied, onSelect }: any) => (
    <div data-testid="flow">
      {applied.map((entry: any) => (
        <button
          key={`${entry.namespace}/${entry.kind}/${entry.name}`}
          onClick={() => onSelect(entry)}
        >
          {`${entry.namespace || '-'}/${entry.kind}/${entry.name}`}
        </button>
      ))}
    </div>
  ),
}));

const source = {
  kind: 'GlobalTenantResource',
  cluster: 'main',
  metadata: { name: 'replication' },
  status: {
    processedItems: [
      { kind: 'ConfigMap', name: 'settings', namespace: 'alpha', version: 'v1' },
      { kind: 'ConfigMap', name: 'settings', namespace: 'beta', version: 'v1' },
      { kind: 'Secret', name: 'credentials', namespace: 'alpha', version: 'v1' },
      {
        kind: 'ClusterRole',
        name: 'viewer',
        version: 'v1',
        group: 'rbac.authorization.k8s.io',
        status: { clusterScoped: true },
      },
    ],
  },
};

function mount(search = '') {
  const history = createMemoryHistory({
    initialEntries: [`/c/main/replication${search}#managed-resources`],
  });
  render(
    <Router history={history}>
      <ManagedResources item={source} />
    </Router>
  );
  return history;
}

function choose(label: string, option: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(screen.getByRole('option', { name: option }));
}

beforeEach(() => {
  mocks.apiGet.mockReset().mockReturnValue(() => Promise.resolve(mocks.cancel));
  mocks.cancel.mockReset();
  mocks.request.mockReset().mockResolvedValue({
    apiVersion: 'v1',
    kind: 'ConfigMap',
    metadata: { name: 'settings', namespace: 'alpha' },
  });
});
afterEach(cleanup);

describe('managed inventory selectors', () => {
  it('loads shared links into both graph and table and watches only matching objects', () => {
    mount('?managedNamespace=alpha&managedKind=ConfigMap');
    for (const id of ['flow', 'inventory']) {
      expect(screen.getByTestId(id).children).toHaveLength(1);
      expect(within(screen.getByTestId(id)).getByText('alpha/ConfigMap/settings')).toBeTruthy();
    }
    expect(mocks.apiGet).toHaveBeenCalledOnce();
    expect(mocks.apiGet.mock.calls[0].slice(1, 3)).toEqual(['settings', 'alpha']);
    expect(screen.getByText(/Showing 1 of 4 managed resources/)).toBeTruthy();
  });

  it('combines selectors, clears them independently and preserves path, query and anchor', async () => {
    const history = mount('?resource=requests.cpu&tab=inventory');
    choose('Namespace', 'alpha');
    expect(screen.getByTestId('inventory').children).toHaveLength(2);
    choose('Resource type', 'Secret');
    expect(screen.getByTestId('flow').children).toHaveLength(1);
    expect(screen.getByTestId('inventory').textContent).toBe('alpha/Secret/credentials');
    let query = new URLSearchParams(history.location.search);
    expect(query.get('managedNamespace')).toBe('alpha');
    expect(query.get('managedKind')).toBe('Secret');
    expect(query.get('resource')).toBe('requests.cpu');
    expect(history.location.pathname).toBe('/c/main/replication');
    expect(history.location.hash).toBe('#managed-resources');
    choose('Namespace', 'All namespaces');
    query = new URLSearchParams(history.location.search);
    expect(query.has('managedNamespace')).toBe(false);
    expect(query.get('managedKind')).toBe('Secret');
    choose('Resource type', 'All resource types');
    expect(history.location.search).toBe('?resource=requests.cpu&tab=inventory');
    expect(screen.getByTestId('inventory').children).toHaveLength(4);
    await waitFor(() => expect(mocks.cancel).toHaveBeenCalled());
  });

  it('handles valid empty combinations and closes an SSA inspection hidden by a filter', async () => {
    mount();
    fireEvent.click(
      within(screen.getByTestId('flow')).getByRole('button', { name: 'alpha/ConfigMap/settings' })
    );
    await screen.findByRole('heading', { name: 'SSA Diff' });
    choose('Namespace', 'beta');
    expect(screen.queryByRole('heading', { name: 'SSA Diff' })).toBeNull();
    choose('Resource type', 'Secret');
    expect(screen.getByText('No managed resources match the selected filters.')).toBeTruthy();
    expect(screen.getByTestId('inventory').children).toHaveLength(0);
    expect(screen.queryByTestId('flow')).toBeNull();
    // The zero-match selection keeps all options so either selector can recover the view.
    choose('Namespace', 'alpha');
    expect(screen.getByTestId('flow').children).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'SSA Diff' })).toBeNull();
  });

  it('restores cluster scope and responds to URL navigation without local filter state', async () => {
    const history = mount('?managedNamespace=-&managedKind=ClusterRole');
    expect(screen.getByTestId('inventory').textContent).toBe('-/ClusterRole/viewer');
    act(() => history.push('/c/main/replication?managedNamespace=alpha&managedKind=Secret'));
    expect(screen.getByTestId('inventory').textContent).toBe('alpha/Secret/credentials');
    act(() => history.goBack());
    await waitFor(() =>
      expect(screen.getByTestId('inventory').textContent).toBe('-/ClusterRole/viewer')
    );
  });
});
