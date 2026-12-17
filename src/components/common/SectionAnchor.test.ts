import { describe, expect, it } from 'vitest';
import {
  anchoredResourceListHeaderProps,
  sectionAnchorHref,
  sectionAnchorId,
} from './SectionAnchor';

describe('section anchors', () => {
  it('preserves the current detail route and query under a document base URL', () => {
    const location = {
      pathname:
        '/headlamp/c/main/customresources/tenantresources.capsule.clastix.io/team/replication',
      search: '?resource=requests.cpu',
    };
    const href = sectionAnchorHref('replication-flow', location);
    expect(new URL(href, 'https://headlamp.example/headlamp/').pathname).toBe(location.pathname);
    expect(href).toBe(`${location.pathname}${location.search}#replication-flow`);
  });
  it('creates readable stable fragment identifiers from section titles', () => {
    expect(sectionAnchorId('Namespace Consumption')).toBe('namespace-consumption');
    expect(sectionAnchorId('RBAC and Controller Overrides')).toBe('rbac-and-controller-overrides');
    expect(sectionAnchorId('Tenant Info & Appearance (optional)')).toBe(
      'tenant-info-appearance-optional'
    );
  });

  it('normalizes accented text and has a safe fallback', () => {
    expect(sectionAnchorId('Résumé Status')).toBe('resume-status');
    expect(sectionAnchorId('***')).toBe('section');
  });

  it('preserves ResourceListView actions without overriding title-side create actions', () => {
    const headerProps = anchoredResourceListHeaderProps('Tenant Resources', {
      headerProps: { actions: ['existing-action'], noNamespaceFilter: true },
    });

    expect(headerProps.noNamespaceFilter).toBe(true);
    expect(headerProps.actions).toHaveLength(2);
    expect(headerProps.actions[0]).toBe('existing-action');
    expect(headerProps).not.toHaveProperty('titleSideActions');
  });
});
