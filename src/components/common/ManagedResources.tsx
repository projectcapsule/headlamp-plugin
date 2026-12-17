import { Icon } from '@iconify/react';
import { ApiProxy, K8s } from '@kinvolk/headlamp-plugin/lib';
import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { DateLabel, SimpleTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { KubeObject } from '@kinvolk/headlamp-plugin/lib/lib/k8s/cluster';
import { makeCustomResourceClass } from '@kinvolk/headlamp-plugin/lib/lib/k8s/crd';
import {
  Alert,
  alpha,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import React from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import {
  getAppliedObjectsForTable,
  getManagedObjectReadyStatus,
  getManagedObjectStatusMessage,
  getPlural,
  type ReplicationDependency,
} from '../../resources/tenantResources';
import { AnchoredSectionBox as SectionBox } from './AnchoredSectionBox';
import { CapsuleNamespaceLink, CapsuleObjectLink } from './CapsuleObjectLink';
import {
  filterManagedResources,
  managedResourceFilterOptions,
  managedResourceFilterSearch,
  managedResourceFiltersFromSearch,
  type ManagedResourceFilterValues,
} from './managedResourceFilters';
import { ManagedResourceFlow, managedResourceKey } from './ManagedResourceFlow';
import { ManagedResourceInventoryFilters } from './ManagedResourceInventoryFilters';
import { replicationTargetManagers } from './replicationFieldManagers';
import { anchoredResourceListHeaderProps, AnchoredSubheading } from './SectionAnchor';
import {
  buildSSAFieldLines,
  type ManagedFieldSelection,
  mergeSSAFields,
  selectReplicationManagedFields,
} from './ssaDiff';

function parseTarget(entry: any): {
  group: string;
  version: string;
  kind: string;
  name: string;
  namespace?: string;
  apiVersion: string;
} {
  const apiVersion = entry?.apiVersion || 'v1';
  const slash = apiVersion.indexOf('/');
  const group = slash > 0 ? apiVersion.substring(0, slash) : '';
  const version = slash > 0 ? apiVersion.substring(slash + 1) : apiVersion;
  return {
    group,
    version,
    kind: entry?.kind || '',
    name: entry?.name || '',
    namespace: entry?.namespace || undefined,
    apiVersion,
  };
}

function inventoryNameLink(item: KubeObject) {
  if (!item?.metadata?.name) return '';
  return <CapsuleObjectLink kubeObject={item}>{item.metadata.name}</CapsuleObjectLink>;
}

/** Fetches the live KubeObjects represented by Capsule's applied inventory. */
export function useFetchedResources(applied: any[], cluster?: string): KubeObject[] {
  const [resources, setResources] = React.useState<KubeObject[]>([]);

  React.useEffect(() => {
    let active = true;
    const cancellations: Array<() => void> = [];
    setResources([]);

    const addResource = (resource: KubeObject) => {
      if (!active) return;
      setResources(previous => {
        const key = managedResourceKey(resource);
        return previous.some(item => managedResourceKey(item) === key)
          ? previous.map(item => (managedResourceKey(item) === key ? resource : item))
          : [...previous, resource];
      });
    };

    (applied || []).forEach((entry: any) => {
      const target = parseTarget(entry);
      if (!target.kind || !target.name) return;

      const builtIn = (K8s as any).ResourceClasses?.[target.kind];
      const fetchResource = (resourceClass: any) => {
        const subscription = resourceClass.apiGet(
          (data: KubeObject) => addResource(data),
          target.name,
          target.namespace,
          () => {},
          { cluster }
        )();
        Promise.resolve(subscription)
          .then(cancel => {
            if (typeof cancel !== 'function') return;
            if (active) cancellations.push(cancel);
            else cancel();
          })
          .catch(() => {
            // The controller's processed-item row remains visible when its live GET fails.
          });
      };

      if (builtIn) {
        fetchResource(builtIn);
      } else {
        fetchResource(
          makeCustomResourceClass({
            kind: target.kind,
            apiInfo: [{ group: target.group, version: target.version }],
            isNamespaced: !!target.namespace,
            singularName: target.kind.toLowerCase(),
            pluralName: getPlural(target.kind),
          })
        );
      }
    });

    return () => {
      active = false;
      cancellations.forEach(cancel => cancel());
    };
  }, [applied, cluster]);

  // Inventory membership comes from Capsule, independently of permission to read each live object.
  return applied.map(entry => {
    const target = parseTarget(entry);
    const stub = {
      cluster,
      apiVersion: target.apiVersion,
      kind: target.kind,
      metadata: {
        name: target.name,
        namespace: target.namespace,
        uid: managedResourceKey(entry),
      },
    } as unknown as KubeObject;
    return (
      resources.find(resource => managedResourceKey(resource) === managedResourceKey(stub)) || stub
    );
  });
}

function ManagedResourcesTable({
  applied,
  inventoryTitle,
  resources,
  onInspect,
  tableId,
}: {
  applied: any[];
  inventoryTitle: string | null;
  resources: KubeObject[];
  onInspect: (item: KubeObject) => void;
  tableId: string;
}) {
  return (
    <ResourceListView
      title={inventoryTitle}
      id={tableId}
      data={resources}
      // The source object's inventory can span namespaces outside the global Tenant filter.
      // Keep every reported row and let Headlamp match nonempty searches against its columns.
      filterFunction={(_item: KubeObject, search?: string) => !search}
      defaultSortingColumn={{ id: 'name', desc: false }}
      enableRowActions={false}
      enableRowSelection={false}
      reflectInURL={false}
      headerProps={
        inventoryTitle
          ? anchoredResourceListHeaderProps(inventoryTitle, {
              headerProps: { noNamespaceFilter: true },
            })
          : { noNamespaceFilter: true }
      }
      columns={[
        {
          id: 'name',
          label: 'Name',
          getValue: (item: KubeObject) => item?.metadata?.name || '',
          render: (item: KubeObject) => inventoryNameLink(item),
        },
        {
          id: 'namespace',
          label: 'Namespace',
          getValue: (item: KubeObject) => item?.metadata?.namespace || '',
          filterVariant: 'select',
        },
        {
          id: 'kind',
          label: 'Kind',
          getValue: (item: KubeObject) => item?.kind || '',
          filterVariant: 'select',
        },
        {
          id: 'ready',
          label: 'Ready',
          getValue: (item: KubeObject) => getManagedObjectReadyStatus(item, applied).label,
          render: (item: KubeObject) => {
            const statusInfo = getManagedObjectReadyStatus(item, applied);
            const color =
              statusInfo.color === 'success'
                ? 'success'
                : statusInfo.color === 'error'
                ? 'error'
                : statusInfo.color === 'warning'
                ? 'warning'
                : 'default';
            return <Chip label={statusInfo.label} color={color} size="small" />;
          },
          filterVariant: 'select',
        },
        {
          id: 'message',
          label: 'Message',
          getValue: (item: KubeObject) => getManagedObjectStatusMessage(item, applied) || '',
          render: (item: KubeObject) => (
            <Typography
              variant="body2"
              color={
                getManagedObjectReadyStatus(item, applied).color === 'error'
                  ? 'error.main'
                  : 'text.secondary'
              }
              sx={{ maxWidth: 420, minWidth: 180, whiteSpace: 'normal' }}
            >
              {getManagedObjectStatusMessage(item, applied) || '—'}
            </Typography>
          ),
        },
        {
          id: 'age',
          label: 'Age',
          getValue: (item: KubeObject) => item?.metadata?.creationTimestamp || '',
          render: (item: KubeObject) => {
            const timestamp = item?.metadata?.creationTimestamp;
            return timestamp ? <DateLabel date={timestamp} /> : '';
          },
        },
        {
          id: 'ssa-diff',
          label: 'SSA Diff',
          getValue: () => '',
          render: (item: KubeObject) => (
            <Button
              size="small"
              variant="text"
              startIcon={<Icon icon="mdi:file-compare" />}
              onClick={() => onInspect(item)}
            >
              Inspect
            </Button>
          ),
          sort: false,
          disableFiltering: true,
        },
      ]}
    />
  );
}

export interface GetResourcesFromAppliedProps {
  applied: any[];
  extraColumns?: any[];
}

/** Backwards-compatible table wrapper retained for other plugin consumers. */
export function GetResourcesFromApplied({ applied, extraColumns }: GetResourcesFromAppliedProps) {
  const resources = useFetchedResources(applied);
  const baseColumns = [
    { label: 'Name', getter: (item: KubeObject) => inventoryNameLink(item) },
    {
      label: 'Namespace',
      getter: (item: KubeObject) => (
        <CapsuleNamespaceLink name={item?.metadata?.namespace} cluster={item?.cluster} />
      ),
    },
    { label: 'Kind', getter: (item: KubeObject) => item?.kind || '' },
    {
      label: 'Ready',
      getter: (item: KubeObject) => {
        const statusInfo = getManagedObjectReadyStatus(item, applied);
        return <Chip label={statusInfo.label} color={statusInfo.color} size="small" />;
      },
    },
    {
      label: 'Message',
      getter: (item: KubeObject) => getManagedObjectStatusMessage(item, applied) || '—',
    },
    {
      label: 'Age',
      getter: (item: KubeObject) => {
        const timestamp = item?.metadata?.creationTimestamp;
        return timestamp ? <DateLabel date={timestamp} /> : '';
      },
    },
  ];

  return (
    <SimpleTable
      columns={[...baseColumns, ...(extraColumns || [])]}
      data={resources}
      emptyMessage="No managed resources."
      reflectInURL={false}
    />
  );
}

function SSADiffPanel({
  selected,
  fetchedObject,
  managedFields,
  fetchError,
  onClose,
}: {
  selected: any;
  fetchedObject: any;
  managedFields: ManagedFieldSelection[];
  fetchError: string | null;
  onClose: () => void;
}) {
  const combinedFields = React.useMemo(
    () => mergeSSAFields(...managedFields.map(field => field.fieldsV1)),
    [managedFields]
  );
  const lines = React.useMemo(
    () =>
      fetchedObject && combinedFields ? buildSSAFieldLines(fetchedObject, combinedFields) : [],
    [fetchedObject, combinedFields]
  );
  const namespace = selected?.namespace || selected?.metadata?.namespace;
  const name = selected?.name || selected?.metadata?.name;
  const kind = selected?.kind || selected?.jsonData?.kind;

  return (
    <Paper variant="outlined" sx={{ mt: 2, overflow: 'hidden', borderRadius: 2 }}>
      <Stack
        direction="row"
        spacing={1.5}
        alignItems="center"
        sx={{ px: 2, py: 1.5, bgcolor: 'action.hover' }}
      >
        <Icon icon="mdi:file-compare" width={24} height={24} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <AnchoredSubheading title="SSA Diff" variant="subtitle1" sx={{ fontWeight: 600 }} />
          <Typography variant="body2" color="text.secondary" noWrap>
            {kind} · {namespace ? `${namespace}/` : ''}
            {name}
          </Typography>
        </Box>
        <Stack direction="row" spacing={0.5} sx={{ maxWidth: '45%', overflow: 'auto' }}>
          {managedFields.map(field => (
            <Tooltip
              key={`${field.manager}-${field.operation}`}
              title={`Field manager: ${field.manager}`}
            >
              <Chip
                size="small"
                color="success"
                variant="outlined"
                label={field.manager}
                sx={{ maxWidth: 260 }}
              />
            </Tooltip>
          ))}
        </Stack>
        <Tooltip title="Close SSA diff">
          <IconButton aria-label="Close SSA diff" size="small" onClick={onClose}>
            <Icon icon="mdi:close" />
          </IconButton>
        </Tooltip>
      </Stack>
      <Divider />

      <Box sx={{ p: 2 }}>
        {fetchError && <Alert severity="error">Error fetching object: {fetchError}</Alert>}
        {!fetchedObject && !fetchError && (
          <Stack direction="row" spacing={1.5} alignItems="center" color="text.secondary">
            <CircularProgress size={20} />
            <Typography variant="body2">Loading live object and SSA ownership…</Typography>
          </Stack>
        )}
        {fetchedObject && !combinedFields && (
          <Alert severity="info">
            This object has no server-side apply field set owned by the replication resource.
          </Alert>
        )}
        {lines.length > 0 && (
          <Stack spacing={1.25}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Chip size="small" color="success" label="SSA-owned field" />
              <Typography variant="caption" color="text.secondary">
                Highlighted lines are owned by the generator or Capsule resource controller; the
                remaining lines are the current live-object context.
              </Typography>
              {managedFields.some(field => field.time) && (
                <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                  Last changed{' '}
                  {new Date(
                    Math.max(
                      ...managedFields
                        .filter(field => field.time)
                        .map(field => new Date(field.time as string).getTime())
                    )
                  ).toLocaleString()}
                </Typography>
              )}
            </Stack>
            <Box
              component="pre"
              sx={theme => ({
                m: 0,
                py: 1,
                overflow: 'auto',
                maxHeight: 480,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1.5,
                bgcolor: alpha(theme.palette.text.primary, 0.025),
                color: 'text.primary',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: '0.78rem',
                lineHeight: 1.55,
              })}
            >
              {lines.map((line, index) => (
                <Box
                  component="span"
                  key={`${index}-${line.text}`}
                  sx={theme => ({
                    display: 'grid',
                    gridTemplateColumns: '3.5rem minmax(max-content, 1fr)',
                    px: 1.25,
                    color: line.managed ? 'success.dark' : 'text.primary',
                    bgcolor: line.managed ? alpha(theme.palette.success.main, 0.12) : 'transparent',
                    fontWeight: line.managed ? 600 : 400,
                  })}
                >
                  <Box component="span" sx={{ color: 'text.disabled', userSelect: 'none' }}>
                    {index + 1}
                  </Box>
                  <Box component="span">{line.text}</Box>
                </Box>
              ))}
            </Box>
          </Stack>
        )}
      </Box>
    </Paper>
  );
}

export interface ManagedResourcesProps {
  dependencies?: ReplicationDependency[];
  inventoryTitle?: string | null;
  item?: any;
  title?: string;
}

export function ManagedResources({
  dependencies = [],
  inventoryTitle = 'Managed resource inventory',
  item,
  title = 'Managed Resources',
}: ManagedResourcesProps) {
  const location = useLocation();
  const history = useHistory();
  const applied = React.useMemo(() => getAppliedObjectsForTable(item), [item]);
  const filterOptions = React.useMemo(() => managedResourceFilterOptions(applied), [applied]);
  const filters = managedResourceFiltersFromSearch(location.search, filterOptions);
  const visibleApplied = React.useMemo(
    () => filterManagedResources(applied, { namespace: filters.namespace, kind: filters.kind }),
    [applied, filters.namespace, filters.kind]
  );
  const resources = useFetchedResources(visibleApplied, item?.cluster);
  const [selected, setSelected] = React.useState<any>(null);
  const [fetchedObject, setFetchedObject] = React.useState<any>(null);
  const [managedFields, setManagedFields] = React.useState<ManagedFieldSelection[]>([]);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const selectedKey = selected ? managedResourceKey(selected) : undefined;
  const selectionVisible = visibleApplied.some(entry => managedResourceKey(entry) === selectedKey);
  const selection = selectionVisible ? selected : null;

  React.useEffect(() => {
    if (selected && !selectionVisible) setSelected(null);
  }, [selected, selectionVisible]);

  const selectFilter = (field: keyof ManagedResourceFilterValues, value: string) => {
    history.replace({
      ...location,
      search: managedResourceFilterSearch(location.search, field, value),
    });
  };

  React.useEffect(() => {
    let active = true;
    if (!selection) {
      setFetchedObject(null);
      setManagedFields([]);
      setFetchError(null);
      return () => {
        active = false;
      };
    }

    setFetchError(null);
    setFetchedObject(null);
    setManagedFields([]);

    const apiVersion = selection.apiVersion || selection.jsonData?.apiVersion || 'v1';
    const kind = selection.kind || selection.jsonData?.kind;
    const objectName = selection.name || selection.metadata?.name;
    const objectNamespace = selection.namespace || selection.metadata?.namespace;
    const prefix =
      apiVersion === 'v1' || !apiVersion.includes('/') ? '/api/v1' : `/apis/${apiVersion}`;
    const plural = getPlural(kind);
    const url = `${prefix}${
      objectNamespace ? `/namespaces/${objectNamespace}` : ''
    }/${plural}/${objectName}`;

    ApiProxy.request(url, { cluster: item?.cluster })
      .then((object: any) => {
        if (!active) return;
        setFetchedObject(object);
        const managedFields: ManagedFieldSelection[] = object?.metadata?.managedFields || [];
        setManagedFields(
          selectReplicationManagedFields(managedFields, replicationTargetManagers(item, object))
        );
      })
      .catch((error: any) => {
        if (active) setFetchError(error?.message || String(error));
      });

    return () => {
      active = false;
    };
  }, [selection, item]);

  const clearSelection = () => setSelected(null);

  if ((!applied || applied.length === 0) && dependencies.length === 0) {
    return (
      <SectionBox title={title}>
        <Typography color="text.secondary">No managed resources reported yet.</Typography>
      </SectionBox>
    );
  }

  return (
    <>
      <SectionBox title={title}>
        <Stack spacing={2}>
          <ManagedResourceInventoryFilters
            filters={filters}
            options={filterOptions}
            total={applied.length}
            visible={visibleApplied.length}
            onChange={selectFilter}
          />
          {visibleApplied.length > 0 || applied.length === 0 ? (
            <ManagedResourceFlow
              item={item}
              applied={visibleApplied}
              resources={resources}
              selectedKey={selectionVisible ? selectedKey : undefined}
              dependencies={dependencies}
              onSelect={setSelected}
            />
          ) : (
            <Typography color="text.secondary">
              No managed resources match the selected filters.
            </Typography>
          )}
        </Stack>

        {selected && selectionVisible && (
          <SSADiffPanel
            selected={selected}
            fetchedObject={fetchedObject}
            managedFields={managedFields}
            fetchError={fetchError}
            onClose={clearSelection}
          />
        )}
      </SectionBox>
      {applied.length > 0 && (
        <ManagedResourcesTable
          applied={visibleApplied}
          inventoryTitle={inventoryTitle}
          resources={resources}
          onInspect={setSelected}
          tableId={`capsule-${String(item?.kind || item?.jsonData?.kind || 'replication-resource')
            .replace(/([a-z])([A-Z])/g, '$1-$2')
            .toLowerCase()}-managed-inventory`}
        />
      )}
    </>
  );
}

export default ManagedResources;
