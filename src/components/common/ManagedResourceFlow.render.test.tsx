// @vitest-environment jsdom
import { fireEvent, render, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ManagedResourceFlow } from './ManagedResourceFlow';

vi.mock('./SectionAnchor', () => ({
  AnchoredSubheading: ({ title }: { title: string }) => <h3>{title}</h3>,
}));
vi.mock('@iconify/react', () => ({ Icon: () => null }));

afterEach(() => vi.unstubAllGlobals());

describe('large replication diagram rendering', () => {
  it('renders 130 visible targets before resize measurement and retains object selection', async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    const applied = Array.from({ length: 130 }, (_, index) => ({
      apiVersion: 'v1',
      kind: 'ConfigMap',
      name: `target-${index}`,
      namespace: 'team',
    }));
    const onSelect = vi.fn();
    const { container, unmount } = render(
      <ManagedResourceFlow
        item={{ kind: 'TenantResource', metadata: { name: 'large', namespace: 'team' } }}
        applied={applied}
        resources={[]}
        onSelect={onSelect}
      />
    );
    await waitFor(() => expect(container.querySelectorAll('.react-flow__node')).toHaveLength(131));
    const targets = Array.from(
      container.querySelectorAll<HTMLElement>('.react-flow__node-managedObject')
    );
    expect(targets).toHaveLength(130);
    expect(targets.every(node => node.style.visibility === 'visible')).toBe(true);
    fireEvent.click(targets[0]);
    expect(onSelect).toHaveBeenCalledWith(applied[0]);
    unmount();
  });
});
