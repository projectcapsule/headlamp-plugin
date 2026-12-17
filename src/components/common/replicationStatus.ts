import type {
  ReplicationControlsSpec,
  ReplicationControlsStatus,
  ReplicationLabelSelector,
} from '../../resources/tenantResources';

export function replicationControls(item: any) {
  const data = item?.jsonData || item || {};
  return {
    spec: (data.spec || {}) as ReplicationControlsSpec,
    status: (data.status || {}) as ReplicationControlsStatus,
    namespace: data.metadata?.namespace as string | undefined,
  };
}

export function replicationSelector(selector?: ReplicationLabelSelector): string {
  const labels = Object.entries(selector?.matchLabels || {})
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`);
  const expressions = (selector?.matchExpressions || []).map(expression => {
    const values = (expression.values || []).join(', ');
    switch (expression.operator) {
      case 'In':
        return `${expression.key} in (${values})`;
      case 'NotIn':
        return `${expression.key} notin (${values})`;
      case 'Exists':
        return expression.key;
      case 'DoesNotExist':
        return `!${expression.key}`;
      default:
        return `${expression.key} ${expression.operator} (${values})`;
    }
  });
  return [...labels, ...expressions].join(', ') || 'All';
}

/** Healthy is controller-authoritative; checkpoint flags alone never prove health. */
export function replicationHealthState(item: any): {
  label: string;
  color: 'default' | 'success' | 'warning' | 'error' | 'info';
  message: string;
} {
  const data = item?.jsonData || item || {};
  const { spec, status } = replicationControls(item);
  if (!spec.healthChecks?.wait) {
    return {
      label: 'Apply only',
      color: 'default',
      message: 'Readiness follows application of resources. Rollout health checks are disabled.',
    };
  }
  const condition = data.status?.conditions?.find((entry: any) => entry.type === 'Healthy');
  const generation = data.metadata?.generation;
  if (
    generation !== undefined &&
    ((condition && condition.observedGeneration !== generation) ||
      (status.health && status.health.observedGeneration !== generation))
  ) {
    return {
      label: 'Reconciling',
      color: 'info',
      message: `Waiting for health assessment of generation ${generation}.`,
    };
  }
  const message = condition?.message || status.health?.message || condition?.reason || '';
  if (status.health?.applying) {
    return { label: 'Applying', color: 'info', message: message || 'Awaiting full application.' };
  }
  if (String(condition?.status).toLowerCase() === 'true') {
    return { label: 'Healthy', color: 'success', message };
  }
  if (String(condition?.status).toLowerCase() === 'false') {
    return { label: 'Unhealthy', color: 'error', message };
  }
  if (condition?.reason === 'HealthCheckProgressing') {
    return { label: 'Checking', color: 'info', message };
  }
  return {
    label: 'Unknown',
    color: 'warning',
    message: message || 'No completed health assessment reported yet.',
  };
}
