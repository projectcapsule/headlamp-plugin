import type { ReactNode } from 'react';
import { capsuleCustomResourceRouteParams } from '../../resources/capsuleCustomResources';
import { CapsuleObjectLink } from './CapsuleObjectLink';

export interface CapsuleResourceLinkProps {
  children?: ReactNode;
  crd: string;
  name: string;
  namespace?: string;
  cluster?: string;
}

/** Canonical Capsule link which opens its rich detail page in a side activity. */
export function CapsuleResourceLink({
  children,
  crd,
  name,
  namespace,
  cluster,
}: CapsuleResourceLinkProps) {
  return (
    <CapsuleObjectLink
      routeName="customresource"
      params={capsuleCustomResourceRouteParams(crd, name, namespace)}
      activeCluster={cluster}
    >
      {children || name}
    </CapsuleObjectLink>
  );
}

export default CapsuleResourceLink;
