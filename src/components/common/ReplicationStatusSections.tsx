import { SimpleTable } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Chip, Stack, Typography } from '@mui/material';
import type {
  ReplicationHealthExpression,
  ReplicationTrigger,
} from '../../resources/tenantResources';
import { AnchoredSectionBox as SectionBox } from './AnchoredSectionBox';
import {
  replicationControls,
  replicationHealthState,
  replicationSelector,
} from './replicationStatus';

function timestamp(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function Expression({ value }: { value?: string }) {
  return (
    <Box component="code" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      {value || '—'}
    </Box>
  );
}

function StatusValues({ rows }: { rows: Array<[string, string | number]> }) {
  return (
    <Box
      component="dl"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'max-content minmax(0, 1fr)' },
        columnGap: 3,
        rowGap: 1,
        mt: 0,
        '& dt': { color: 'text.secondary' },
        '& dd': { m: 0, overflowWrap: 'anywhere' },
      }}
    >
      {rows.map(([label, value]) => (
        <Box key={label} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2">
            {label}
          </Typography>
          <Typography component="dd" variant="body2">
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

export function ReplicationTriggersSection({ item }: { item?: any }) {
  const { spec, status, namespace } = replicationControls(item);
  const triggers = spec.triggers || [];
  return (
    <SectionBox title="Triggers">
      {triggers.length === 0 ? (
        <Typography color="text.secondary">No watch triggers configured.</Typography>
      ) : (
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Matching resource changes request reconciliation. Capsule-managed resources are
            excluded; periodic resync recovers missed events.
          </Typography>
          <StatusValues
            rows={[
              ['Minimum interval', spec.triggerMinInterval || '10s'],
              ['Last triggered', timestamp(status.trigger?.lastTriggeredAt)],
              ['Observed request', status.trigger?.observedRequest || '—'],
              ['Next periodic resync', timestamp(status.nextResyncAt)],
            ]}
          />
          <SimpleTable
            data={triggers}
            columns={[
              { label: 'Name', getter: (trigger: ReplicationTrigger) => trigger.name },
              {
                label: 'Operations',
                getter: (trigger: ReplicationTrigger) =>
                  trigger.operations
                    ?.map(operation => (operation === '*' ? 'CREATE, UPDATE, DELETE' : operation))
                    .join(', ') || '—',
              },
              {
                label: 'API groups',
                getter: (trigger: ReplicationTrigger) =>
                  trigger.apiGroups?.map(group => group || 'core').join(', ') || '—',
              },
              {
                label: 'API versions',
                getter: (trigger: ReplicationTrigger) => trigger.apiVersions?.join(', ') || '—',
              },
              {
                label: 'Resources',
                getter: (trigger: ReplicationTrigger) => trigger.resources?.join(', ') || '—',
              },
              {
                label: 'Source namespaces',
                getter: (trigger: ReplicationTrigger) =>
                  namespace || replicationSelector(trigger.namespaceSelector),
              },
              {
                label: 'Object selector',
                getter: (trigger: ReplicationTrigger) =>
                  replicationSelector(trigger.objectSelector),
              },
              {
                label: 'Match conditions (CEL)',
                getter: (trigger: ReplicationTrigger) => (
                  <Stack spacing={1} sx={{ minWidth: 200, maxWidth: 480 }}>
                    {trigger.matchConditions?.length
                      ? trigger.matchConditions.map(condition => (
                          <Box key={condition.name}>
                            <Typography variant="caption" color="text.secondary">
                              {condition.name}
                            </Typography>
                            <Box>
                              <Expression value={condition.expression} />
                            </Box>
                          </Box>
                        ))
                      : '—'}
                  </Stack>
                ),
              },
            ]}
            reflectInURL={false}
          />
        </Stack>
      )}
    </SectionBox>
  );
}

export function ReplicationHealthSection({ item }: { item?: any }) {
  const { spec, status } = replicationControls(item);
  const state = replicationHealthState(item);
  const health = status.health;
  const expressions = spec.healthChecks?.expressions || [];
  return (
    <SectionBox title="Health">
      <Stack spacing={2}>
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Chip size="small" label={state.label} color={state.color} />
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            {state.message}
          </Typography>
        </Stack>
        {spec.healthChecks?.wait && (
          <>
            <StatusValues
              rows={[
                ['Rollout timeout', spec.healthChecks.timeout || '5m'],
                [
                  'Assessment',
                  expressions.length
                    ? 'Custom CEL expressions with kstatus fallback'
                    : 'Built-in kstatus',
                ],
                ['Observed generation', health?.observedGeneration ?? '—'],
                ['Started', timestamp(health?.startedAt)],
                ['Deadline', timestamp(health?.deadline)],
                ['Last assessment requested', timestamp(health?.requestedAt)],
                ['Next health check', timestamp(health?.nextCheckAt)],
                ...(health
                  ? ([
                      ['Scan cursor', health.cursor ?? 0],
                      ['Pending targets observed', health.pending ? 'Yes' : 'No'],
                      ['Failed targets observed', health.failed ? 'Yes' : 'No'],
                      ['Revision', health.revision || '—'],
                    ] as Array<[string, string | number]>)
                  : []),
              ]}
            />
            {health?.message && health.message !== state.message && (
              <Typography variant="body2">{health.message}</Typography>
            )}
            <Typography variant="body2" color="text.secondary">
              Readiness waits for applied targets to become healthy. Scan progress is a controller
              checkpoint; target inventory is shown under Managed Resources.
            </Typography>
            {expressions.length > 0 && (
              <>
                <Typography variant="body2" color="text.secondary">
                  CEL checks run in order: In progress, Failed, Current. API groups and kinds
                  determine matching; the served API version is ignored.
                </Typography>
                <SimpleTable
                  data={expressions}
                  columns={[
                    {
                      label: 'API version',
                      getter: (expression: ReplicationHealthExpression) => expression.apiVersion,
                    },
                    {
                      label: 'Kind',
                      getter: (expression: ReplicationHealthExpression) => expression.kind,
                    },
                    {
                      label: 'In progress',
                      getter: (expression: ReplicationHealthExpression) => (
                        <Expression value={expression.inProgress} />
                      ),
                    },
                    {
                      label: 'Failed',
                      getter: (expression: ReplicationHealthExpression) => (
                        <Expression value={expression.failed} />
                      ),
                    },
                    {
                      label: 'Current',
                      getter: (expression: ReplicationHealthExpression) => (
                        <Expression value={expression.current} />
                      ),
                    },
                  ]}
                  reflectInURL={false}
                />
              </>
            )}
          </>
        )}
      </Stack>
    </SectionBox>
  );
}
