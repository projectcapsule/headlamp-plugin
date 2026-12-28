import { createTheme, ThemeProvider } from '@mui/material/styles';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import { SnackbarProvider } from 'notistack';
import { useEffect, useState } from 'react';
import { Router } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { dispatch, list } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  list: {
    items: [
      {
        metadata: { name: 'solar' },
        status: { namespaces: ['solar-dev', 'solar-prod'], state: 'Active' },
      },
      { metadata: { name: 'wind' }, status: { namespaces: ['wind-dev'], state: 'Active' } },
    ] as any[],
    listeners: [] as Array<() => void>,
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => dispatch,
}));

vi.mock('../../resources/tenants', () => ({
  Tenants: {
    useList: () => {
      const [, setTick] = useState(0);
      useEffect(() => {
        const listener = () => setTick(value => value + 1);
        list.listeners.push(listener);
        return () => {
          list.listeners = list.listeners.filter(entry => entry !== listener);
        };
      }, []);
      return [list.items, null];
    },
  },
}));

import { TenantBox } from './TenantBox';

const theme = createTheme({
  palette: {
    sidebar: { selectedBackground: '#f2e600' },
  } as any,
});

function mount(search = '') {
  const history = createMemoryHistory({
    initialEntries: [`/c/main/capsule/overview${search}`],
  });
  render(
    <ThemeProvider theme={theme}>
      <SnackbarProvider>
        <Router history={history}>
          <TenantBox />
        </Router>
      </SnackbarProvider>
    </ThemeProvider>
  );
  return history;
}

function namespacePayloads() {
  return dispatch.mock.calls
    .map(call => call[0])
    .filter(action => action?.type === 'filter/setNamespaceFilter')
    .map(action => action.payload as string[]);
}

function trigger() {
  return screen.getByRole('button', { hidden: true });
}

function openMenu() {
  fireEvent.click(trigger());
}

function expectTrigger(text: string) {
  expect(trigger().textContent).toContain(text);
}

function publishTenantList() {
  list.items = list.items.map(item => ({
    ...item,
    status: { ...item.status },
  }));
  list.listeners.forEach(listener => listener());
}

function clickTenant(name: string) {
  fireEvent.click(within(screen.getByRole('menu')).getByText(name));
}

function clickNoFilter() {
  fireEvent.click(screen.getByText('Show resources from every namespace'));
}

beforeEach(() => {
  list.items = [
    {
      metadata: { name: 'solar' },
      status: { namespaces: ['solar-dev', 'solar-prod'], state: 'Active' },
    },
    { metadata: { name: 'wind' }, status: { namespaces: ['wind-dev'], state: 'Active' } },
  ];
  list.listeners = [];
  localStorage.clear();
  dispatch.mockClear();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as any;
});

afterEach(() => {
  cleanup();
});

describe('TenantBox namespace filter', () => {
  it('clears the namespace filter after every tenant is unchecked', () => {
    const history = mount('?tab=usage');
    openMenu();
    clickTenant('solar');
    clickTenant('wind');
    expectTrigger('2 Tenants');
    expect(namespacePayloads().at(-1)).toEqual(['solar-dev', 'solar-prod', 'wind-dev']);

    clickTenant('solar');
    clickTenant('wind');

    expectTrigger('No Tenant Filter');
    expect(namespacePayloads().at(-1)).toEqual([]);
    expect(JSON.parse(localStorage.getItem('selectedTenantNames') || 'null')).toEqual([]);
    expect(new URLSearchParams(history.location.search).get('namespace')).toBeNull();
    expect(new URLSearchParams(history.location.search).get('tab')).toBe('usage');
  });

  it('clears the namespace filter from No Tenant Filter after selecting every tenant', () => {
    mount();
    openMenu();
    clickTenant('solar');
    clickTenant('wind');
    clickNoFilter();

    expectTrigger('No Tenant Filter');
    expect(namespacePayloads().at(-1)).toEqual([]);
  });

  it('does not restore the last tenant when the list refreshes in the same click as clear', () => {
    mount();
    openMenu();
    clickTenant('solar');
    clickTenant('wind');

    const clear = screen.getByText('Show resources from every namespace');
    clear.addEventListener('click', publishTenantList, true);
    fireEvent.click(clear);

    expectTrigger('No Tenant Filter');
    expect(namespacePayloads().at(-1)).toEqual([]);
    expect(JSON.parse(localStorage.getItem('selectedTenantNames') || 'null')).toEqual([]);
  });

  it('does not keep the last tenant when that tenant is unchecked during a list refresh', () => {
    const history = mount('?namespace=wind-dev&tab=usage');
    openMenu();
    clickTenant('solar');
    clickTenant('wind');
    clickTenant('solar');

    const wind = within(screen.getByRole('menu')).getByText('wind');
    wind.addEventListener('click', publishTenantList, true);
    fireEvent.click(wind);

    expectTrigger('No Tenant Filter');
    expect(namespacePayloads().at(-1)).toEqual([]);
    expect(JSON.parse(localStorage.getItem('selectedTenantNames') || 'null')).toEqual([]);
    expect(new URLSearchParams(history.location.search).get('namespace')).toBeNull();
    expect(new URLSearchParams(history.location.search).get('tab')).toBe('usage');
  });

  it('leaves a namespace chosen after the Tenant filter is cleared', () => {
    const history = mount();
    openMenu();
    clickTenant('wind');
    clickNoFilter();
    act(() => {
      history.push({ ...history.location, search: '?namespace=manual&tab=usage' });
      publishTenantList();
    });

    expectTrigger('No Tenant Filter');
    expect(new URLSearchParams(history.location.search).get('namespace')).toBe('manual');
    expect(new URLSearchParams(history.location.search).get('tab')).toBe('usage');
  });
});
