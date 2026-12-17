import { Icon } from '@iconify/react';
import { Activity, Router } from '@kinvolk/headlamp-plugin/lib';
import { Link as HeadlampLink } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import type { SxProps, Theme } from '@mui/material';
import { Link as MuiLink } from '@mui/material';
import type { ComponentType, MouseEvent, ReactNode } from 'react';
import { Link as RouterLink, MemoryRouter, Route, useLocation } from 'react-router-dom';
import {
  CAPSULE_CRDS,
  capsuleCustomResourceRouteParams,
} from '../../resources/capsuleCustomResources';
import { getPlural } from '../../resources/tenantResources.helpers';

const capsuleDetailRoutes = new Map<string, Router.Route>();

/** Reuse the registered rich page in object activities as well as canonical URLs. */
export function registerCapsuleObjectDetailRoute(crd: string, route: Router.Route) {
  capsuleDetailRoutes.set(crd, route);
}

export interface CapsuleObjectLinkProps {
  children?: ReactNode;
  routeName?: string;
  params?: Record<string, any>;
  kubeObject?: any;
  activeCluster?: string;
  tooltip?: boolean | string;
  sx?: SxProps<Theme>;
}

/** Object links always open a Headlamp side activity, independent of drawer preferences. */
export function CapsuleObjectLink({
  children,
  routeName: routeNameProp,
  params: paramsProp = {},
  kubeObject,
  activeCluster,
  tooltip,
  sx,
}: CapsuleObjectLinkProps) {
  const location = useLocation();
  const data = kubeObject?.jsonData || kubeObject;
  const metadata = data?.metadata || {};
  const kind = data?.kind || kubeObject?.kind || kubeObject?._class?.().kind;
  const cluster =
    activeCluster ||
    kubeObject?.cluster ||
    paramsProp.cluster ||
    location.pathname.match(/^\/c\/([^/]+)/)?.[1];
  let routeName = routeNameProp || (kind === 'CustomResourceDefinition' ? 'crd' : kind);
  let params: Record<string, any> = { ...paramsProp, ...(cluster ? { cluster } : {}) };

  if (kubeObject) {
    params = { ...params, name: metadata.name, namespace: metadata.namespace };
    const capsuleCrd = CAPSULE_CRDS[kind as keyof typeof CAPSULE_CRDS];
    if (capsuleCrd || !Router.getRoute(routeName)) {
      const group = (data?.apiVersion || '').split('/').slice(0, -1).join('/');
      routeName = 'customresource';
      params = {
        ...params,
        ...capsuleCustomResourceRouteParams(
          capsuleCrd || `${getPlural(kind)}.${group}`,
          metadata.name,
          metadata.namespace
        ),
      };
    }
  }

  const route =
    (routeName === 'customresource' && capsuleDetailRoutes.get(params.crd)) ||
    Router.getRoute(routeName);
  const name = params.crName || params.name;
  const label = children || name;

  // Collection shortcuts keep their normal navigation behavior.
  if (!name || !route) {
    return (
      <HeadlampLink
        routeName={routeName || ''}
        params={params}
        activeCluster={cluster}
        tooltip={tooltip}
        sx={sx}
      >
        {label}
      </HeadlampLink>
    );
  }

  const href = Router.createRouteURL(routeName, params);
  const Component = route.component as ComponentType<any>;
  const resourceKind =
    kind ||
    Object.entries(CAPSULE_CRDS).find(([, crd]) => crd === params.crd)?.[0] ||
    params.crd?.split('.')[0] ||
    routeName;
  const title = `${resourceKind} ${name}`;
  const handleClick = (event: MouseEvent) => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    event.preventDefault();
    event.stopPropagation();
    Activity.launch({
      // Include the complete canonical identity: namespace, CRD and source cluster.
      id: `capsule-object ${href}`,
      title,
      hideTitleInHeader: true,
      location: 'split-right',
      temporary: true,
      cluster,
      icon: <Icon icon="mdi:file-document-outline" width="100%" height="100%" />,
      content: (
        <MemoryRouter initialEntries={[href]}>
          <Route path={Router.getRoutePath(route)}>
            <Component
              name={name}
              crName={params.crName}
              crd={params.crd}
              namespace={params.namespace === '-' ? undefined : params.namespace}
              cluster={cluster}
            />
          </Route>
        </MemoryRouter>
      ),
    });
  };

  return (
    <MuiLink
      component={RouterLink}
      to={href}
      onClick={handleClick}
      title={typeof tooltip === 'string' ? tooltip : tooltip ? name : undefined}
      sx={[{ cursor: 'pointer' }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {label}
    </MuiLink>
  );
}

export function CapsuleNamespaceLink({ name, cluster }: { name?: string; cluster?: string }) {
  return name ? (
    <CapsuleObjectLink routeName="namespace" params={{ name }} activeCluster={cluster}>
      {name}
    </CapsuleObjectLink>
  ) : (
    <>—</>
  );
}
