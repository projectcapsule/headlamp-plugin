// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import { Router as TestRouter, useHistory, useLocation, useParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAPSULE_CRDS } from '../../resources/capsuleCustomResources';
import {
  CapsuleNamespaceLink,
  CapsuleObjectLink,
  registerCapsuleObjectDetailRoute,
} from './CapsuleObjectLink';
import { CapsuleResourceLink } from './CapsuleResourceLink';

const mocks = vi.hoisted(() => ({ launch: vi.fn(), native: vi.fn() }));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  Activity: { launch: mocks.launch },
  Router: {
    getRoute: (name: string) => {
      const paths: Record<string, string> = {
        namespace: '/namespaces/:name',
        configmap: '/configmaps/:namespace/:name',
        clusterrole: '/clusterroles/:name',
        customresource: '/customresources/:crd/:namespace/:crName',
      };
      const path = paths[name?.toLowerCase()];
      return path ? { path, component: (props: any) => mocks.native(props) } : undefined;
    },
    getRoutePath: (route: any) => `/c/:cluster${route.path}`,
    createRouteURL: (name: string, params: any) => {
      const prefix = `/c/${params.cluster || 'main'}`;
      if (name === 'customresource')
        return `${prefix}/customresources/${params.crd}/${params.namespace}/${params.crName}`;
      const plural = name.toLowerCase() === 'namespace' ? 'namespaces' : `${name.toLowerCase()}s`;
      return `${prefix}/${plural}/${params.namespace ? `${params.namespace}/` : ''}${params.name}`;
    },
  },
}));
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: ({ children }: any) => <span>{children}</span>,
}));

function Detail() {
  const params = useParams<{
    crName?: string;
    namespace?: string;
    name?: string;
    cluster?: string;
  }>();
  const location = useLocation();
  const history = useHistory();
  return (
    <>
      <div data-testid="detail">{JSON.stringify({ ...params, search: location.search })}</div>
      <button onClick={() => history.replace({ ...location, search: '?resource=requests.cpu' })}>
        Filter detail
      </button>
    </>
  );
}

function mount(link: React.ReactNode) {
  const history = createMemoryHistory({
    initialEntries: ['/c/main/capsule/replications?managedKind=ConfigMap#managed-resources'],
  });
  render(<TestRouter history={history}>{link}</TestRouter>);
  return history;
}

beforeEach(() => {
  mocks.launch.mockReset();
  mocks.native.mockReset().mockImplementation(() => <Detail />);
});
afterEach(cleanup);

describe('Capsule object side tabs', () => {
  it('opens a native target in the source cluster without navigating the inventory', () => {
    const history = mount(
      <CapsuleObjectLink
        kubeObject={{
          kind: 'ConfigMap',
          cluster: 'remote',
          metadata: { name: 'settings', namespace: 'team' },
        }}
      />
    );
    const original = { ...history.location };
    fireEvent.click(screen.getByRole('link', { name: 'settings' }));
    const activity = mocks.launch.mock.calls[0][0];
    expect(activity).toMatchObject({ location: 'split-right', cluster: 'remote', temporary: true });
    expect(history.location).toEqual(original);
    render(activity.content);
    expect(mocks.native).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'settings',
        namespace: 'team',
        cluster: 'remote',
      })
    );
    expect(JSON.parse(screen.getByTestId('detail').textContent!)).toMatchObject({
      name: 'settings',
      namespace: 'team',
      cluster: 'remote',
    });
  });

  it('reuses the rich Capsule page with isolated route parameters and filter history', () => {
    registerCapsuleObjectDetailRoute(CAPSULE_CRDS.TenantResource, {
      path: `/customresources/${CAPSULE_CRDS.TenantResource}/:namespace/:crName`,
      sidebar: null,
      component: Detail,
    });
    const history = mount(
      <CapsuleResourceLink crd={CAPSULE_CRDS.TenantResource} name="replication" namespace="alpha" />
    );
    const original = { ...history.location };
    fireEvent.click(screen.getByRole('link', { name: 'replication' }));
    render(mocks.launch.mock.calls[0][0].content);
    expect(JSON.parse(screen.getByTestId('detail').textContent!)).toMatchObject({
      crName: 'replication',
      namespace: 'alpha',
      cluster: 'main',
      search: '',
    });
    expect(mocks.native).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Filter detail' }));
    expect(JSON.parse(screen.getByTestId('detail').textContent!).search).toBe(
      '?resource=requests.cpu'
    );
    expect(history.location).toEqual(original);
  });

  it('opens a Namespace without changing the table scope or URL', () => {
    const history = mount(<CapsuleNamespaceLink name="team" cluster="remote" />);
    fireEvent.click(screen.getByRole('link', { name: 'team' }));
    expect(history.location.search).toBe('?managedKind=ConfigMap');
    expect(history.location.hash).toBe('#managed-resources');
    render(mocks.launch.mock.calls[0][0].content);
    expect(mocks.native).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'team', cluster: 'remote' })
    );
  });

  it('keeps objects with the same name in different namespaces in separate tabs', () => {
    mount(
      <>
        <CapsuleResourceLink crd="widgets.example.io" name="shared" namespace="alpha">
          Alpha
        </CapsuleResourceLink>
        <CapsuleResourceLink crd="widgets.example.io" name="shared" namespace="beta">
          Beta
        </CapsuleResourceLink>
      </>
    );
    fireEvent.click(screen.getByRole('link', { name: 'Alpha' }));
    fireEvent.click(screen.getByRole('link', { name: 'Beta' }));
    const ids = mocks.launch.mock.calls.map(([activity]) => activity.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids[0]).toContain('/alpha/shared');
    expect(ids[1]).toContain('/beta/shared');
  });

  it('retains canonical links for modified clicks and supports cluster-scoped targets', () => {
    mount(<CapsuleObjectLink kubeObject={{ kind: 'ClusterRole', metadata: { name: 'viewer' } }} />);
    const link = screen.getByRole('link', { name: 'viewer' });
    expect(link.getAttribute('href')).toBe('/c/main/clusterroles/viewer');
    fireEvent.click(link, { ctrlKey: true });
    expect(mocks.launch).not.toHaveBeenCalled();
    fireEvent.click(link);
    render(mocks.launch.mock.calls[0][0].content);
    expect(mocks.native).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'viewer', namespace: undefined })
    );
  });
});
