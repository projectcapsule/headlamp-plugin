import { FormControl, InputLabel, MenuItem, Select, Stack, Typography } from '@mui/material';
import {
  ALL_MANAGED_RESOURCES,
  CLUSTER_SCOPED_RESOURCES,
  type ManagedResourceFilterOptions,
  type ManagedResourceFilterValues,
} from './managedResourceFilters';

export function ManagedResourceInventoryFilters({
  filters,
  options,
  total,
  visible,
  onChange,
}: {
  filters: ManagedResourceFilterValues;
  options: ManagedResourceFilterOptions;
  total: number;
  visible: number;
  onChange: (field: keyof ManagedResourceFilterValues, value: string) => void;
}) {
  return (
    <Stack spacing={1}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        flexWrap="wrap"
        useFlexGap
      >
        <FormControl size="small" sx={{ minWidth: 220, maxWidth: { sm: 360 } }}>
          <InputLabel id="managed-resource-namespace-label">Namespace</InputLabel>
          <Select
            labelId="managed-resource-namespace-label"
            label="Namespace"
            value={filters.namespace}
            onChange={event => onChange('namespace', event.target.value)}
            inputProps={{ 'aria-label': 'Managed resource namespace' }}
          >
            <MenuItem value={ALL_MANAGED_RESOURCES}>All namespaces</MenuItem>
            {options.namespaces.map(namespace => (
              <MenuItem key={namespace} value={namespace}>
                {namespace === CLUSTER_SCOPED_RESOURCES ? 'Cluster scoped' : namespace}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 220, maxWidth: { sm: 360 } }}>
          <InputLabel id="managed-resource-kind-label">Resource type</InputLabel>
          <Select
            labelId="managed-resource-kind-label"
            label="Resource type"
            value={filters.kind}
            onChange={event => onChange('kind', event.target.value)}
            inputProps={{ 'aria-label': 'Managed resource type' }}
          >
            <MenuItem value={ALL_MANAGED_RESOURCES}>All resource types</MenuItem>
            {options.kinds.map(kind => (
              <MenuItem key={kind} value={kind}>
                {kind}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>
      <Typography variant="body2" color="text.secondary">
        Showing {visible} of {total} managed resources. Filters apply to the diagram and inventory.
      </Typography>
    </Stack>
  );
}
